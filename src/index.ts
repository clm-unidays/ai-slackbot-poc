// A pseudo-code version of your indexing script
import { GoogleGenerativeAI, TaskType } from "@google/generative-ai";
import { Pinecone } from "@pinecone-database/pinecone";
import fs from "fs"; // Import Node.js File System module
import path from "path";
import dotenv from "dotenv";
dotenv.config();

// 1. --- CONFIGURATION ---
const DUMMY_DATA_FILE = path.resolve("./dummy-docs.json");

// TO DO: Replace with your actual API keys and index names

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;

const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
const embeddingModel = genAI.getGenerativeModel({
  model: "text-embedding-004",
});
const pinecone = new Pinecone({ apiKey: process.env.PINEONE_API_KEY });

// 2. --- EXTRACT DATA (From Local JSON) ---
async function getDummyDocs() {
  console.log(`Reading from: ${DUMMY_DATA_FILE}`);
  const fileContents = fs.readFileSync(DUMMY_DATA_FILE, "utf-8");
  return JSON.parse(fileContents); // An array of page objects
}

// 3. --- CHUNK DATA ---
function chunkPage(page: {
  id: string;
  title: string;
  body: string;
}): string[] {
  // We're splitting by double newlines (paragraphs)
  return page.body.split("\n\n");
}

// 4. --- CREATE EMBEDDINGS & STORE (Gemini + Pinecone) ---
async function runIndexing() {
  const pages = await getDummyDocs();
  const pineconeIndex = pinecone.index(process.env.PINEONE_INDEX);

  for (const page of pages) {
    const chunks = chunkPage(page);

    // Create embeddings in batches
    const embeddingResponses = await embeddingModel.batchEmbedContents({
      requests: chunks.map((chunk) => ({
        content: { role: "user", parts: [{ text: chunk }] },
        taskType: TaskType.RETRIEVAL_DOCUMENT, // Important for RAG
      })),
    });

    const vectors = embeddingResponses.embeddings.map((embedding, i) => ({
      id: `${page.id}_chunk_${i}`,
      values: embedding.values,
      metadata: {
        originalText: chunks[i] ?? "", // CRITICAL: Store the original text
        title: page.title,
        url: `dummy-doc-id-${page.id}`, // Simple URL for the PoC
      },
    }));

    // Upsert (upload) the vectors to Pinecone
    await pineconeIndex.upsert(vectors);
    console.log(`Indexed ${chunks.length} chunks for page: ${page.title}`);
  }
  console.log("Indexing complete!");
}

runIndexing();
