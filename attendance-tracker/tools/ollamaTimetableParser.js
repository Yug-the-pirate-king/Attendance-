// Dev-only helper: parse timetable images/screenshots using a local Ollama model.
// This script is NOT shipped to users. Run it from your machine when you want to
// convert a timetable image into the JSON format the app expects.
//
// Usage:
//   1. Install Ollama and pull a vision model, e.g.:
//        ollama pull llava
//   2. Set the model name in your .env file (see .env.sample).
//   3. Run:
//        node tools/ollamaTimetableParser.js path/to/timetable.png
//   4. Copy the printed JSON into the app's manual timetable preview.
//
// Requirements:
//   - Node.js 18+
//   - Ollama running locally on http://localhost:11434
//   - npm package: dotenv (install with `npm install -D dotenv`)

import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434'
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llava'

const SYSTEM_PROMPT = `You are a timetable parser. Look at the image and return ONLY a JSON array of lecture objects. Each object must have:
- day_of_week: one of Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday
- subject_name: string
- subject_code: string or empty string
- room_number: string or empty string
- start_time: HH:MM in 24-hour format
- end_time: HH:MM in 24-hour format
- batch: "ALL", "Batch 1", or "Batch 2"

Rules:
- One row per lecture time slot.
- If the same subject spans multiple hours, split it into multiple 1-hour rows unless the original slot is clearly a single multi-hour block.
- Use 24-hour time.
- Do not include breaks as rows.
- Return only the JSON array, no markdown, no explanation.`

async function main() {
  const imagePath = process.argv[2]
  if (!imagePath) {
    console.error('Usage: node ollamaTimetableParser.js <path-to-image>')
    process.exit(1)
  }

  const resolved = path.resolve(imagePath)
  if (!fs.existsSync(resolved)) {
    console.error(`File not found: ${resolved}`)
    process.exit(1)
  }

  const base64Image = fs.readFileSync(resolved).toString('base64')

  const payload = {
    model: OLLAMA_MODEL,
    system: SYSTEM_PROMPT,
    prompt: 'Extract the weekly timetable from this image as JSON.',
    images: [base64Image],
    stream: false,
    format: 'json',
    options: {
      temperature: 0.2,
    },
  }

  try {
    const res = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    if (!res.ok) {
      throw new Error(`Ollama returned ${res.status}: ${await res.text()}`)
    }

    const data = await res.json()
    const raw = data.response?.trim() || ''

    // Try to extract JSON array even if wrapped in markdown fences
    const match = raw.match(/\[[\s\S]*\]/)
    const jsonText = match ? match[0] : raw

    let parsed
    try {
      parsed = JSON.parse(jsonText)
    } catch (err) {
      console.error('Could not parse model output as JSON:')
      console.error(raw)
      throw err
    }

    // Normalize each row
    const normalized = parsed.map((row) => ({
      day_of_week: row.day_of_week || 'Monday',
      subject_name: String(row.subject_name || ''),
      subject_code: String(row.subject_code || ''),
      room_number: String(row.room_number || ''),
      start_time: String(row.start_time || '09:00'),
      end_time: String(row.end_time || '10:00'),
      batch: ['Batch 1', 'Batch 2'].includes(row.batch) ? row.batch : 'ALL',
    }))

    const outPath = path.join(__dirname, 'parsed-timetable.json')
    fs.writeFileSync(outPath, JSON.stringify(normalized, null, 2))

    console.log('\nParsed timetable:\n')
    console.log(JSON.stringify(normalized, null, 2))
    console.log(`\nSaved to ${outPath}`)
  } catch (err) {
    console.error('Error:', err.message)
    process.exit(1)
  }
}

main()
