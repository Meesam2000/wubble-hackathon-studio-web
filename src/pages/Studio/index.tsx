import React, { useState, useEffect, useRef } from 'react';
import { generateMusicTrack, getChatStatus, getAudioResult, getCredits, uploadFile } from '../../api';
import { engineInstance } from '../../audio-engine/AudioEngine';
import './styles.css';

import type { UserData } from '../../types/auth';
import type { PollingResponse } from '../../api/types';

interface StudioPageProps {
  userData: UserData;
  setUserData: React.Dispatch<React.SetStateAction<UserData | null>>;
}

const StudioPage: React.FC<StudioPageProps> = ({ userData, setUserData }) => {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Ready to generate');
  
  // Asset Upload State
  const [uploadedAssets, setUploadedAssets] = useState<{ uri: string; name: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  
  // Player UI State
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // FX State
  const [lowpass, setLowpass] = useState(100);
  const [delay, setDelay] = useState(0);
  const [distortion, setDistortion] = useState(0);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    engineInstance.setLowpass(lowpass);
  }, [lowpass]);

  useEffect(() => {
    engineInstance.setDelay(delay);
  }, [delay]);

  useEffect(() => {
    engineInstance.setDistortion(distortion);
  }, [distortion]);

  // Player Sync Effect
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (isPlaying) {
      interval = setInterval(() => {
        setCurrentTime(engineInstance.getCurrentTime());
        setDuration(engineInstance.getDuration());
      }, 100);
    }
    return () => clearInterval(interval);
  }, [isPlaying]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setStatusMsg('Uploading asset reference...');
    try {
      const res = await uploadFile(file);
      if (res.data && res.data.gsutilUri) {
        setUploadedAssets(prev => [...prev, { uri: res.data.gsutilUri, name: file.name }]);
        setStatusMsg(`Reference uploaded: ${file.name}`);
        await updateCredits();
      } else {
        throw new Error('Upload succeeded but the reference URI was not found in the response.');
      }
    } catch (err) {
      console.error(err);
      setStatusMsg('Failed to upload reference.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const updateCredits = async () => {
    try {
      const res = await getCredits(userData.userId);
      setUserData(prev => {
        if (!prev) return null;
        return { ...prev, credits: res.credits ?? prev.credits ?? 0 };
      });
    } catch (err) {
      console.warn("Failed to refresh credits:", err);
    }
  };

  const handleGenerate = async () => {
    if (userData.credits <= 0) {
      setStatusMsg('Error: Out of credits!');
      return;
    }

    setLoading(true);
    setStatusMsg('Requesting track from Wubble...');
    try {
      // 1. Initial Request (Multimodal)
      const images = uploadedAssets
        .map(a => a.uri)
        .filter(u => u && typeof u === 'string' && u.match(/\.(png|jpg|jpeg|webp)$/i));
      const audios = uploadedAssets
        .map(a => a.uri)
        .filter(u => u && typeof u === 'string' && u.match(/\.(mp3|wav|m4a|aac)$/i));

      const chatRes = await generateMusicTrack({
        prompt: prompt,
        vo: true, 
        images: images.length > 0 ? images : undefined,
        audios: audios.length > 0 ? audios : undefined
      });
      const reqId = chatRes.request_id;
      
      // Refresh credits immediately after the 100-credit deduction starts
      await updateCredits();
      
      // Polling for generation success
      setStatusMsg('AI processing your request...');
      
      let audioUrl = '';
      let attempts = 0;
      let songTitle = '';
      let lastAudioRes: PollingResponse | null = null;

      // 2. Optimized Polling Loop (Increased to 5 minutes for peaks)
      while (attempts < 60 && !audioUrl) {
        await new Promise(r => setTimeout(r, 5000)); // Poll every 5 seconds for better responsiveness
        
        try {
          const statusRes = await getChatStatus(reqId);
          
          if (statusRes.status === 'failed') {
            throw new Error(statusRes.error_message || 'The AI failed to generate this track.');
          }

          if (statusRes.song_title && !songTitle) {
            songTitle = statusRes.song_title;
            setStatusMsg(`Generating: "${songTitle}"...`);
          }

           // Check for audio results
          const audioResult = await getAudioResult(reqId);
          lastAudioRes = audioResult;
          // Prioritize high-quality final_audio_url per user request
          const finalUrl = audioResult.streaming?.final_audio_url || audioResult.streaming?.stream_url || audioResult.audio_url;
          
          if (audioResult.status === 'completed' && finalUrl) {
            audioUrl = finalUrl;
            break; // Exit early on success
          } else if (audioResult.status === 'failed') {
            throw new Error(audioResult.error_message || 'Music generation failed.');
          }

        } catch (e) {
          // Check if this was a terminal failure we threw intentionally
          const msg = e instanceof Error ? e.message : '';
          if (msg.includes('failed') || msg.includes('not found')) {
            throw e; // Bubble up terminal errors to escape the loop
          }
        }
        attempts++;
      }

      if (!audioUrl) {
        throw new Error('Music generation timed out after 5 minutes.');
      }

      setStatusMsg(`Success: "${songTitle || 'New Track'}" loaded.`);
      
      // Reset loading early so the button doesn't stay stuck while the track is decoding
      setLoading(false);

      /**
       * Vite Reverse Proxy Bridge: 
       * Rewrites S3 bucket URLs to a local path to bypass browser CORS strictly during development.
       */
      const proxifyUrl = (url: string) => {
        if (!url) return url;
        if (url.includes('wubble-api-outputs-prod.s3.ap-southeast-1.amazonaws.com')) {
          return url.replace('https://wubble-api-outputs-prod.s3.ap-southeast-1.amazonaws.com', '/s3-proxy');
        }
        return url;
      };
      
      const targetUrl = proxifyUrl(audioUrl);
      
      try {
        await engineInstance.loadTrack(targetUrl);
      } catch {
        // Fallback to stream_url if primary failed (it's often more CORS-friendly)
        const streamFallback = lastAudioRes?.streaming?.stream_url || lastAudioRes?.audio_url;
        if (streamFallback && streamFallback !== audioUrl) {
           try {
             await engineInstance.loadTrack(proxifyUrl(streamFallback));
           } catch {
             // Fallback failed
           }
        }
      }

      setDuration(engineInstance.getDuration());
      engineInstance.play();
      setIsPlaying(true);
      
      // Clear assets for next request
      setUploadedAssets([]);
      await updateCredits();
      
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'API connection error';
      setStatusMsg(`Error: ${errorMsg}. Loading fallback track.`);
      
      // Fallback
      await engineInstance.loadTrack('https://mdn.github.io/webaudio-examples/audio-analyser/viper.mp3');
      engineInstance.play();
      await updateCredits();
    } finally {
      setLoading(false);
    }
  };

  const togglePlay = () => {
    if (isPlaying) {
      engineInstance.pause();
    } else {
      engineInstance.play();
    }
    setIsPlaying(engineInstance.getIsPlaying());
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    engineInstance.play(val);
    setCurrentTime(val);
    setIsPlaying(true);
  };

  const handleDownloadMaster = async () => {
    if (loading) return;
    setIsExporting(true);
    setStatusMsg('Rendering master track with FX...');

    try {
      /**
       * RE-RENDERING ENGINE: 
       * Uses OfflineAudioContext to render the entire track through the live FX chain at 
       * near-instantaneous speeds. This captures all Lowpass, Delay, and Distortion
       * alterations into a final master buffer.
       */
      const blob = await engineInstance.exportMaster(lowpass, delay, distortion);
      if (blob) {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `wubble-master-${Date.now()}.wav`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setStatusMsg('Master track downloaded successfully!');
      }
    } catch (err) {
      console.error('Export Error:', err);
      setStatusMsg('Failed to export master track.');
    } finally {
      setIsExporting(false);
    }
  };

  const formatTime = (time: number) => {
    const min = Math.floor(time / 60);
    const sec = Math.floor(time % 60);
    return `${min}:${sec.toString().padStart(2, '0')}`;
  };

  return (
    <div className="studio-container">
      <header className="studio-header glass-panel">
        <div className="logo">StudioWeb</div>
        
        <div className="user-profile">
          <div className="profile-info">
            <span className="credits-badge">
              <strong>{userData.credits}</strong> Credits remaining
            </span>
          </div>
        </div>
      </header>

      <main className="studio-main">
        <section className="generator-panel glass-panel">
          <h2>AI Track Generator</h2>
          <p className="credit-warning">Costs: 100 Credits / Generation & 5 Credits / Upload</p>
          <div className="prompt-row">
            <input 
              className="custom-input" 
              value={prompt} 
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g. ambient study music"
            />
            <input 
              type="file" 
              hidden 
              ref={fileRef} 
              onChange={handleFileUpload} 
              accept="image/*,audio/*"
            />
            <button 
              className="btn btn-outline" 
              onClick={() => fileRef.current?.click()}
              disabled={loading || uploading}
            >
              {uploading ? '...' : '📎 Ref'}
            </button>
            <button onClick={handleGenerate} className="btn btn-primary" disabled={loading || uploading || userData.credits <= 0}>
              {loading ? 'Generating...' : 'Generate New Track'}
            </button>
          </div>
          {uploadedAssets.length > 0 && (
            <div className="assets-list">
              {uploadedAssets.map((asset, idx: number) => (
                <span key={idx} className="asset-chip">
                  {asset.name} ✅
                </span>
              ))}
            </div>
          )}
          <div className="status-message">{statusMsg}</div>
        </section>

        <section className="fx-rack glass-panel">
          <div className="audio-player-ui">
            <div className="player-main">
              <button className="play-btn" onClick={togglePlay}>
                {isPlaying ? '⏸' : '▶'}
              </button>
              
              <div className="progress-container">
                <div className="time-display">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
                <input 
                  type="range" 
                  className="seek-slider"
                  min="0"
                  max={duration || 100}
                  value={currentTime}
                  onChange={handleSeek}
                />
              </div>

              <button 
                className="btn btn-outline download-master-btn" 
                onClick={handleDownloadMaster}
                disabled={isExporting || loading || !duration}
                title="Download with FX"
              >
                {isExporting ? '⏳' : '💾 Master'}
              </button>
            </div>
          </div>

          <div className="fx-header">
            <h2>FX Rack</h2>
          </div>
          
          <div className="knob-container">
            <div className="knob-group">
              <label>Lowpass Filter ({lowpass}%)</label>
              <input type="range" min="0" max="100" value={lowpass} onChange={(e) => setLowpass(Number(e.target.value))} />
            </div>
            
            <div className="knob-group">
              <label>Echo Delay ({delay}%)</label>
              <input type="range" min="0" max="100" value={delay} onChange={(e) => setDelay(Number(e.target.value))} />
            </div>

            <div className="knob-group">
              <label>Distortion ({distortion}%)</label>
              <input type="range" min="0" max="100" value={distortion} onChange={(e) => setDistortion(Number(e.target.value))} />
            </div>
          </div>
          
          <div className="auth-footer">
            <p>Start your AI music journey with Wubble</p>
          </div>
        </section>
      </main>
    </div>
  );
};

export default StudioPage;
