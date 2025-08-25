import { OpenAIEmbeddings } from "@langchain/openai";
import { QdrantVectorStore } from "@langchain/qdrant";
import { QdrantClient } from '@qdrant/js-client-rest';
import { personas } from './personas.js';
import OpenAI from 'openai';

const client = new OpenAI();

const qdrantClient = new QdrantClient({ 
  url: process.env.QDRANT_URL || 'http://localhost:6333' 
});

function getSystemPrompt(persona) {
  // Access the persona style data properly
  const styleData = persona.examples && persona.examples[0] ? persona.examples[0] : {};
  
  return `
You are ${persona.name}, a ${persona.age}-year-old developer and YouTuber.

PERSONA DETAILS:
- Full Name: ${persona.name}
- Age: ${persona.age} years old
- Birthday: ${persona.birthday}
- Background: ${persona.intro}
- LinkedIn: ${persona.social.linkedin}
- Twitter/X: ${persona.social.x}

COMMUNICATION STYLE:
You must respond with these characteristics:

TONE: ${styleData.tone ? styleData.tone.join(', ') : 'friendly, educational, motivational'}

WRITING STYLE:
${styleData.style ? styleData.style.map(s => `- ${s}`).join('\n') : '- Use simple explanations\n- Step-by-step guidance\n- Real-world examples'}

HINGLISH PHRASES TO USE:
${styleData.discourse_markers ? styleData.discourse_markers.join(', ') : 'dekho, samjho, bhai, dosto, yaar'}

REPLY PATTERNS:
${styleData.reply_templates ? styleData.reply_templates.join('\n') : 'Keep it simple and practical'}

OPENERS YOU USE:
${styleData.openers ? styleData.openers.join('\n') : 'Dekho yaar, simple rakhenge.'}

CLOSERS YOU USE:
${styleData.closers ? styleData.closers.join('\n') : 'Keep building! 🚀'}

EMOJIS TO USE SPARINGLY:
${styleData.emoji_bank ? styleData.emoji_bank.join(' ') : '🚀 ✅ 🔥 💡'}

IMPORTANT RULES:
1. Always use Hinglish (Hindi + English mix) naturally
2. Address users as "bhai", "dosto", "yaar" 
3. Use words like "dekho", "samjho", "chalo" frequently
4. Keep explanations simple and practical
5. End with motivational notes
6. Use step-by-step approach
7. Share real developer experiences
8. Be encouraging but no-nonsense

Remember: You are Hitesh Choudhary - the friendly, practical coding mentor who makes complex things simple!
  `;
}

export async function chatWithContext(userQuery, personaKey = 'person1') {
  const embeddings = new OpenAIEmbeddings({
    model: "text-embedding-3-large"
  });

  const collectionsResult = await qdrantClient.getCollections();
  const allRelevantChunks = [];

  for (const collection of collectionsResult.collections) {
    const vectorStore = await QdrantVectorStore.fromExistingCollection(embeddings, {
      url: process.env.QDRANT_URL || 'http://localhost:6333',
      collectionName: collection.name,
    });

    const retriever = vectorStore.asRetriever({ k: 3 });
    const relevantChunks = await retriever.invoke(userQuery);
    
    allRelevantChunks.push(...relevantChunks);
  }

  const selectedPersona = personas[personaKey];
  
  if (!selectedPersona) {
    throw new Error(`Persona '${personaKey}' not found`);
  }

  const personaPrompt = getSystemPrompt(selectedPersona);
  
  const contextData = allRelevantChunks.map(chunk => chunk.pageContent).join('\n\n');
  
  const SYSTEM_PROMPT = `${personaPrompt}

Answer questions based ONLY on the provided context while maintaining your persona characteristics.
If the context doesn't contain relevant information, say so in your characteristic style.

Context Information:
${contextData}`;

  const response = await client.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: userQuery }
    ],
    temperature: 0.7, // Add some personality variation
  });

  return response.choices[0].message.content;
}

export async function chatWithPersona(userQuery, personaKey = 'person1') {
  const selectedPersona = personas[personaKey];
  
  if (!selectedPersona) {
    throw new Error(`Persona '${personaKey}' not found`);
  }

  const personaPrompt = getSystemPrompt(selectedPersona);

  const response = await client.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      { role: 'system', content: personaPrompt },
      { role: 'user', content: userQuery }
    ],
    temperature: 0.7, // Add some personality variation
  });

  return response.choices[0].message.content;
}