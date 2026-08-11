require('dotenv').config();

const key = process.env.GEMINI_API_KEY;

fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`)
  .then((res) => res.json())
  .then((data) => {
    const names = data.models.map((m) => m.name);
    console.log(names.join('\n'));
  })
  .catch((err) => console.error(err));