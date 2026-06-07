import { NextResponse } from 'next/server';

export async function POST(req: Request) {
  try {
    const { message } = await req.json();
    const apiKey = "AQ.Ab8RN6Iee7V2tc8iLaBU0uZEHrzudDJycvMHCQ0kaw3TcIjbaw";

    if (!apiKey) {
      return NextResponse.json(
        { error: 'Το GEMINI_API_KEY λείπει από το αρχείο .env.local' },
        { status: 500 }
      );
    }

    // Κλήση στο επίσημο API της Google για το μοντέλο gemini-3.5-flash
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent",
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Είσαι ο FocusAssistant AI, ένας εταιρικός βοηθός παραγωγικότητας. Απαντάς σύντομα, υποστηρικτικά και έξυπνα σε υπαλλήλους, δίνοντας συμβουλές για τη διαχείριση του χρόνου, τη συγκέντρωση και την καταπολέμηση της κόπωσης. Ο υπάλληλος σου λέει: ${message}`,
                },
              ],
            },
          ],
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json(
        { error: data.error?.message || 'Σφάλμα κατά την κλήση του Gemini API' },
        { status: response.status }
      );
    }

    const aiReply = data.candidates?.[0]?.content?.parts?.[0]?.text || 'Δεν επέστρεψε απάντηση το μοντέλο.';
    return NextResponse.json({ reply: aiReply });
  } catch (error) {
    console.error('Gemini API Route Error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}