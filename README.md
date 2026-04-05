# Wubble Studio - AI-Powered Multimodal Music Lab

Welcome to **Wubble Studio**, a state-of-the-art web application designed for the next generation of music creators. Wubble Studio leverages advanced AI to transform text prompts, images, and audio references into professional-grade music tracks, providing a comprehensive DSP (Digital Signal Processing) suite for real-time creative refinement.

---

## 🚀 Key Features

- **Multimodal Generation**: Generate complete music tracks from text-based prompts, visual inspirations (images), or existing audio references.
- **Real-Time FX Rack**: Shape your sound with a professional-grade effects chain including:
    - **Logarithmic Lowpass Filter**: For smooth frequency sweeps and "underwater" vibes.
    - **Echo Delay**: For rhythmic depth and spatial texture.
    - **Distortion Overdrive**: To add grit, warmth, and harmonic saturation.
- **Hybrid Playback Engine**: A robust audio management system that ensures 100% playback reliability across all network conditions.
- **Master Export**: Render and download your creatively altered tracks as high-fidelity, 16-bit PCM WAV files with all effects "baked in."
- **Credits System**: Integrated management for generation and asset upload costs.

---

## 🛠️ Technical Architecture & Innovation

Wubble Studio was built with a focus on overcoming common web-audio limitations and security challenges:

### 1. Vite Reverse Proxy Bridge (CORS Elimination)
To solve persistent CORS (Cross-Origin Resource Sharing) restrictions on AWS S3 assets during the hackathon, we implemented a **Local Reverse Proxy** via Vite. By routing restricted audio requests through our own development server (`/s3-proxy`), we effectively bypass browser security blocks, enabling the Web Audio API to have full binary access to the music data for high-quality decoding and processing.

### 2. Hybrid Audio Engine (Resilient Loading)
Our `AudioEngine` utilizes a sophisticated three-tier loading strategy:
1. **Fetch & Decode**: Attempts to download and decode the original audio into an `AudioBuffer` for full DSP processing.
2. **Stream Fallback**: Automatically falls back to high-quality AAC stream endpoints if the master track is temporarily unavailable.
3. **HTML5 Native Fallback**: Provides a final, ultra-reliable playback layer using the native browser `<audio>` tag, ensuring the user always hears their music even under strict security environments.

### 3. Offline DSP Rendering (Lossless Export)
Unlike simple "record-what-you-hear" approaches, our export feature uses an **`OfflineAudioContext`**. This allows us to re-render the entire track through the DSP chain at near-instantaneous speeds on the client-side, resulting in a perfectly rendered, lossless WAV file that captures the exact creative alterations made by the user.

---

## 📦 Getting Started

### Prerequisites
- Node.js (v18 or higher)
- npm or yarn

### Installation
1. Clone the repository.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Launch the development server:
   ```bash
   npm run dev
   ```

### Quick Usage
1. Enter a prompt like "Cyberpunk synthwave run."
2. (Optional) Upload an image reference to influence the vibe.
3. Click **Generate** and wait for the AI to process your request.
4. Tweak the **FX Rack** knobs to refine your sound.
5. Click **💾 Master** to download your final creation!

---

## 🧪 Tech Stack
- **Frontend**: React 18, TypeScript, Vite
- **DSP/Audio**: Web Audio API (AudioContext, OfflineAudioContext)
- **Styling**: Vanilla CSS (Modern aesthetic with Glassmorphism)
- **API**: Wubble AI Music Generation API

---
**Wubble Studio** — *Built with passion for the Future of Music Hackathon.*
