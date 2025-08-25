import 'dotenv/config';
import { SRTLoader } from "@langchain/community/document_loaders/fs/srt";
import { OpenAIEmbeddings } from "@langchain/openai";
import { QdrantVectorStore } from "@langchain/qdrant";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";

export async function initIndexing(pdfFilePath, collectionName) {
  const loader = new SRTLoader(pdfFilePath);
  const docs = await loader.load();

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 2000,
    chunkOverlap: 200,
  });
  const splitDocs = await splitter.splitDocuments(docs);

  const embeddings = new OpenAIEmbeddings({
    model: "text-embedding-3-large"
  });

  await QdrantVectorStore.fromDocuments(splitDocs, embeddings, {
    collectionName: collectionName,
    url: "http://localhost:6333"
  });

  console.log("Indexing completed");
}
