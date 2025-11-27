// A pseudo-code version of your server script
import { App, ExpressReceiver } from "@slack/bolt";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { Pinecone } from "@pinecone-database/pinecone";

// --- CONFIGURATION ---
// (Load all your API keys and models as in Phase 1)

const PINEONE_API_KEY =
  "pcsk_3fACyU_85Y4yyutaPPtXCcSqoLUBfFJX6ps3yfSeHjqq1SzNEY7cFtmMCpMkn8J8YEZTGN";
const PINEONE_INDEX = "confluence-poc-docs";

const GEMINI_API_KEY = "AIzaSyD3uOAg_BDI7P3ppYNaB64enL4d9L6lhzA";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const embeddingModel = genAI.getGenerativeModel({
  model: "text-embedding-004",
});
const generativeModel = genAI.getGenerativeModel({ model: "gemini-1.5-flash" }); // For answering
const pinecone = new Pinecone({ apiKey: process.env.PINEONE_API_KEY });
const pineconeIndex = pinecone.index(PINEONE_INDEX);

// --- SLACK APP SETUP ---
const receiver = new ExpressReceiver({
  signingSecret: "d85690b441e859ffac2c3a724c51c0c4",
});
const app = new App({
  token: "6sB4PaYtLXaBQ2Iwdp4hAjwH",
  receiver: receiver,
});

// --- THE SLASH COMMAND LOGIC ---
app.command("/docs", async ({ command, ack, respond }) => {
  // 1. Acknowledge the command immediately (avoids Slack timeouts)
  await ack("Searching the docs for: " + command.text);

  try {
    // 2. Embed the User's Question
    const questionEmbedding = await embeddingModel.embedContent(command.text);

    // 3. Search the Vector DB
    const searchResults = await pineconeIndex.query({
      vector: questionEmbedding.embedding.values,
      topK: 5, // Get top 5 most relevant chunks
      includeMetadata: true,
    });

    // 4. Retrieve Context (The original text)
    const context = searchResults.matches
      .map((match) => match.metadata?.originalText)
      .join("\n\n");

    // 5. Build the Prompt for the AI
    const prompt = `
      You are a helpful assistant. Use the following context from our
      Confluence documentation to answer the user's question.
      If the answer is not in the context, say "I could not find
      that information in the documentation."

      CONTEXT:
      ---
      ${context}
      ---
      
      QUESTION:
      ${command.text}
      
      ANSWER:
    `;

    // 6. Generate the Answer
    const result = await generativeModel.generateContent(prompt);
    const answer = result.response.text();

    // 7. Respond in Slack
    await respond(answer);
  } catch (error) {
    console.error(error);
    await respond("Sorry, I encountered an error.");
  }
});

// Start the server
(async () => {
  await app.start(process.env.PORT || 3000);
  console.log("⚡️ Slack Bot is running!");
})();
