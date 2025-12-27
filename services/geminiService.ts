
import { GoogleGenAI, Type, GenerateContentResponse } from "@google/genai";
import { TaskSpec, OERResource, GroundingChunk } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });

export const generateTaskSpec = async (title: string, description: string): Promise<TaskSpec> => {
  const model = "gemini-3-flash-preview";
  
  // First, generate the code and tests - this is the core part
  const codePrompt = `
    As an expert Python developer using a Specification-Driven Development (SDD) approach:
    Generate a clean, professional Python implementation and a corresponding unittest/pytest class for the following task:
    Task Title: ${title}
    Task Description: ${description}
    
    The code should follow PEP 8 standards. Include type hints.
  `;

  let codeData: { pythonCode: string; testCase: string };
  try {
    const codeResponse = await ai.models.generateContent({
      model,
      contents: codePrompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            pythonCode: { type: Type.STRING, description: "The Python implementation code" },
            testCase: { type: Type.STRING, description: "The unit test code" },
          },
          required: ["pythonCode", "testCase"]
        }
      }
    });
    codeData = JSON.parse(codeResponse.text || '{"pythonCode": "", "testCase": ""}');
  } catch (error) {
    console.error("Core implementation generation failed:", error);
    throw new Error("Failed to generate Python implementation. Please check your network connection or API key.");
  }

  // Second, search for OER (Open Educational Resources) using grounding - handle separately
  let oerResources: OERResource[] = [];
  let oerError: string | undefined;

  try {
    const oerPrompt = `Find educational resources, official documentation, and high-quality tutorials for learning about: ${title}. Focus on Python implementation details and best practices.`;
    
    const oerResponse = await ai.models.generateContent({
      model,
      contents: oerPrompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const groundingChunks = (oerResponse.candidates?.[0]?.groundingMetadata?.groundingChunks || []) as GroundingChunk[];
    
    oerResources = groundingChunks
      .filter(chunk => chunk.web)
      .map(chunk => ({
        title: chunk.web?.title || 'Resource',
        url: chunk.web?.uri || '',
        description: 'Found via Google Search grounding for educational reference.'
      }))
      .slice(0, 5);
      
    if (oerResources.length === 0) {
        oerError = "No specific educational resources found for this topic.";
    }
  } catch (error) {
    console.warn("OER Resource fetching failed:", error);
    oerError = "Implementation support search failed. You can still use the generated code below.";
  }

  return {
    pythonCode: codeData.pythonCode,
    testCase: codeData.testCase,
    oerResources,
    oerError
  };
};
