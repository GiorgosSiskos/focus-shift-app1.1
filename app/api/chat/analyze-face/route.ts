import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const { image } = await req.json();
    const apiKey = process.env.GCP_API_KEY;

    if (!image) {
      return NextResponse.json({ state: 'focused' });
    }

    const base64Data = image.replace(/^data:image\/\w+;base64,/, "");

    // Οδηγίες με μαθηματική ακρίβεια για να αποφύγουμε τυχαίες διαγνώσεις
    const prompt = `
      You are a precise biometric monitoring system. Analyze this webcam image of an employee.
      Identify their exact state and return ONLY a JSON object.
      
      CRITICAL CRITERIA:
      - "fatigued": ONLY if their eyes are completely closed for sleep, blinking heavily, yawning, or their head is resting directly on their hand/desk due to exhaustion.
      - "distracted": ONLY if their face is turned completely away from the screen, looking at a smartphone in their hands, or looking at someone else in the room.
      - "focused": If they are looking towards the screen/camera with open eyes, even if they have a neutral expression or are blinking normally.

      Response format must be exactly: { "state": "focused" } or { "state": "distracted" } or { "state": "fatigued" }
    `;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              { text: prompt },
              { inlineData: { mimeType: "image/jpeg", data: base64Data } }
            ]
          }],
          generationConfig: { 
            responseMimeType: "application/json",
            temperature: 0.1 // Χαμηλό temperature για σταθερές και λογικές απαντήσεις
          }
        })
      }
    );

    const data = await response.json();

    // Αν η Google επιστρέψει error (π.χ. Rate Limit), μένει focused για να μην πέφτει χωρίς λόγο
    if (data.error) {
      console.error("⚠️ Gemini API Rate Limit/Error:", data.error.message);
      return NextResponse.json({ state: 'focused' });
    }

    const responseText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!responseText) {
      return NextResponse.json({ state: 'focused' });
    }

    // Καθαρισμός του JSON
    let cleanText = responseText.trim();
    if (cleanText.startsWith("```")) {
      cleanText = cleanText.replace(/^```json/, "").replace(/```$/, "").trim();
    }

    const result = JSON.parse(cleanText);
    
    // Επιβεβαίωση ότι η απάντηση είναι έγκυρη
    const validStates = ['focused', 'distracted', 'fatigued'];
    const finalState = validStates.includes(result.state) ? result.state : 'focused';

    console.log("🎯 [REALTIME DIAGNOSIS]:", finalState);
    return NextResponse.json({ state: finalState });

  } catch (err) {
    console.error("💥 Server Error:", err);
    return NextResponse.json({ state: 'focused' });
  }
}