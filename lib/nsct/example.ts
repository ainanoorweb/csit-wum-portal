// A worked Part B example, written for the portal (scenario PB03, streetlights).
export const EXAMPLE_PROMPT = `Role
You are a software analyst helping a small municipal committee in Pakistan design a simple, low-cost complaint and repair system.

Context
- Qasimabad's committee gets streetlight complaints by phone and WhatsApp. A clerk types them into a spreadsheet.
- Three repair crews share one van and get a printed list each morning.
- Residents say some lights stay broken for weeks and some complaints disappear.
- Budget is small. Staff have basic computer skills. Most residents have WhatsApp; some only SMS.

What I want from you
1. Problem: List the likely reasons complaints are lost or delayed (for example duplicates, no unique ID, no status, poor routing). For each, say what data would confirm or rule it out.
2. Data model: Propose the tables (complaint, pole/light, crew, visit) with key fields and how each complaint gets a unique ticket number sent back to the resident.
3. Workflow: Describe each status (received → assigned → visited → fixed / needs parts) and who changes it. Show how the daily crew list is ordered (for example by location cluster and waiting time).
4. Tools: Suggest options from cheapest (shared spreadsheet + WhatsApp templates) to a small web app. For each, give cost, skills needed and what can go wrong.
5. Testing: How do we know it works? Give 3–4 measures (median days to fix, % complaints with a ticket, repeat complaints) and a 4-week pilot plan in one ward.
6. Limits and fairness: State your assumptions. Point out where you are unsure. Make sure poorer areas are not served last, and that residents' phone numbers are kept private.

Output format
Use the six numbered headings above. Use short bullet points and one small table for the data model. Keep it under 800 words.`;

export const EXAMPLE_NOTES = [
  'It gives the AI a clear **role** and the real **context** (people, budget, phones), so the answer fits Pakistan and the committee.',
  'It asks for **causes and evidence** before solutions: this earns "understanding the problem" marks.',
  'It names computing ideas (**unique ticket ID, statuses, data model, routing**) without writing code.',
  'It asks **how to test** the system with measures and a pilot, and what can **go wrong**.',
  'It asks the AI to state **assumptions, uncertainty, privacy and fairness**: "tools and their limits".',
  'It ends with a **clear output format**, which makes the prompt easy to follow.',
];
