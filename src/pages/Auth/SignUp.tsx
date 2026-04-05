import React, { useState } from 'react';
import { createWubbleUser, createApiKey } from '../../api';
import { createSessionToken } from '../../utils/authSession';

import type { UserData } from '../../types/auth';

interface SignUpProps {
  onLogin: (data: UserData) => void;
}

const SignUp: React.FC<SignUpProps> = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [plan, setPlan] = useState('Free'); // Default plan
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      // 1. Create User
      const userRes = await createWubbleUser({ username, email, plan });
      
      // 2. Fetch API Key for this user
      let token = '';
      const keyRes = await createApiKey({ email });
      const rawRes = keyRes as unknown as Record<string, unknown>;
      console.log('SignUp Key Result:', rawRes);

      if (typeof rawRes.api_key === 'string') token = rawRes.api_key;
      else if (typeof rawRes.apiKey === 'string') token = rawRes.apiKey;
      else if (typeof rawRes.token === 'string') token = rawRes.token;
      else if (typeof rawRes.key === 'string') token = rawRes.key;

      console.log('Derived Token:', token);

      // 3. Commit to Session Storage
      if (token && token !== 'undefined') {
        localStorage.setItem('wubble_api_key', token);
        
        // Generate Persistent JWT Session
        const userData: UserData = {
          username: username,
          userId: userRes.user?.id || `u_${Date.now()}`,
          credits: userRes.user?.creditsRemaining || 0
        };
        const sessionToken = await createSessionToken(userData, token);
        localStorage.setItem('wubble_session_jwt', sessionToken);
        
        onLogin(userData);
      } else {
        throw new Error('User created but failed to retrieve access key.');
      }

    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'An error occurred during account creation.';
      console.error(err);
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-panel glass-panel">
      <h1>Join StudioWeb</h1>
      <p className="auth-subtitle">Powered by Wubble AI</p>

      {error && <div className="error-message">{error}</div>}

      <form onSubmit={handleSignUp}>
        <div className="form-group">
          <label>Username</label>
          <input type="text" className="custom-input" value={username} onChange={(e) => setUsername(e.target.value)} required />
        </div>
        <div className="form-group">
          <label>Email</label>
          <input type="email" className="custom-input" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="form-group">
          <label>Plan</label>
          <select className="custom-input" value={plan} onChange={(e) => setPlan(e.target.value)}>
            <option value="Free">Free</option>
            <option value="Pro">Pro</option>
          </select>
        </div>
        <button type="submit" className="btn btn-primary full-width" disabled={loading}>
          {loading ? 'Processing...' : 'Create Account & Enter'}
        </button>
      </form>

      <div className="auth-footer">
        <p>Start your AI music journey with Wubble</p>
      </div>
    </div>
  );
};

export default SignUp;
