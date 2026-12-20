# Application desk

Paste a job posting. The desk checks whether you can apply (sponsorship, citizenship, clearance, term), then writes a one-page resume, a cover letter, or answers to application questions from your own profile, in your voice. Drafts download as PDF or HTML.

It is a static page plus one serverless function (`api/generate.js`) that calls Google's Gemini API. The Gemini key and the shared password live only in Vercel environment variables, so visitors never see them.

Each person's profile and saved applications stay in their own browser (`localStorage`). Nothing personal is stored in this repository or on the server.

## Deploy on Vercel

1. Get a Gemini API key at [Google AI Studio](https://aistudio.google.com/apikey) ("Create API key").
2. On [vercel.com](https://vercel.com), sign in with GitHub, choose **Add New → Project**, and import this repository.
3. Set **Root Directory** to `application-desk`. Leave the framework preset as **Other** and the build settings empty.
4. Under **Environment Variables**, add:
   - `GEMINI_API_KEY`: the key from step 1
   - `APP_PASSWORD`: the password you will give your friends
5. Deploy, then open the `*.vercel.app` link and enter the password.

Optional variables: `GEMINI_MODEL` (default `gemini-flash-latest`) and `GEMINI_FALLBACK` (default `gemini-flash-lite-latest`, used when the main model is busy or over its free limit).

To change the password later, edit `APP_PASSWORD` in Vercel and redeploy. Everyone has to enter the new one.

## Using it

- First visit: enter the password, then fill in **Your profile** (or **Load from a file** if you saved one).
- **Save to a file** downloads your profile so you can load it in another browser.
- The free Gemini tier has daily limits that are plenty for a few people. Google may use free-tier inputs to improve its models, so leave out anything you would not want stored.

## Local check

The page needs the function, so open it through `vercel dev` (Vercel CLI) with the two variables in a `.env` file, not by double-clicking `index.html`.

Fonts: Inter (SIL Open Font License, `fonts/LICENSE-inter.txt`). PDF output: pdfmake 0.2.10 (MIT, `vendor/LICENSE-pdfmake.txt`).
