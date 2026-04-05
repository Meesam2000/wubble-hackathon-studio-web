import type { 
  CreateUserRequest, 
  CreateUserResponse, 
  CreateApiKeyRequest, 
  CreateApiKeyResponse, 
  ChatRequest, 
  ChatResponse, 
  StatusResponse, 
  PollingResponse, 
  UploadResponse, 
  GetCreditsResponse 
} from './types';

// Use env variables or fallback for local development
// Standardize the Base URL
const getBaseUrl = () => {
  // If we have an override in .env, use it. Otherwise use official production API.
  const url = import.meta.env.VITE_WUBBLE_API_URL || 'https://api.wubble.ai';
  return url.replace(/\/v1\/?$/, ''); // Strip /v1 if present
};

const getHeaders = () => {
  // Try to pull from raw localStorage first for speed
  const token = localStorage.getItem('wubble_api_key');
  
  // If not there, the JWT session is our fallback (source of truth)
  if (!token) {
    const session = localStorage.getItem('wubble_session_jwt');
    if (session) {
       // We'd ideally decode it here, but sync localStorage is better.
       // For now, our Login screen persists both.
    }
  }

  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token || import.meta.env.VITE_WUBBLE_API_KEY || ''}`,
  };
};

export const createWubbleUser = async (data: CreateUserRequest): Promise<CreateUserResponse> => {
  const payload = { email: data.email, plan: data.plan?.toLowerCase() || 'free' };
  
  const response = await fetch(`${getBaseUrl()}/api/user`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(payload),
  });
  
  if (!response.ok) {
    let errorData;
    try {
      errorData = await response.json();
    } catch {
      // ignore
    }
    throw new Error(errorData?.error || errorData?.message || `Failed to create user: ${response.status}`);
  }
  
  return response.json();
};

export const createApiKey = async (data: CreateApiKeyRequest): Promise<CreateApiKeyResponse> => {
  const payload = { email: data.email };
  
  let response = await fetch(`${getBaseUrl()}/api/v1/apikeys`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) throw new Error('Failed to create API key');
  
  let result = await response.json();
  console.log('API Key Response 1:', result);

  // If the message is "Existing API key deactivated", we need to hit the API again to get the actual key
  if (result.message === 'Existing API key deactivated') {
    console.log('Retrying API key request...');
    response = await fetch(`${getBaseUrl()}/api/v1/apikeys`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error('Failed to create API key on retry');
    result = await response.json();
    console.log('API Key Response 2 (Retry):', result);
  }

  return result;
};

export const getCredits = async (userId?: string): Promise<GetCreditsResponse> => {
  // Prioitize the official v1/credits endpoint as requested
  const url = userId ? `${getBaseUrl()}/api/v1/credits?user_id=${userId}` : `${getBaseUrl()}/api/v1/credits`;
  
  const response = await fetch(url, { 
    headers: getHeaders() 
  });

  if (!response.ok) {
    if (response.status === 401) {
       localStorage.removeItem('wubble_api_key');
    }
    throw new Error('Failed to fetch credits from Wubble API');
  }

  const data = await response.json();
  
  // Map the API response to our internal credits logic
  // The API returns { "credits_remaining": number }
  const creditsValue = data.credits_remaining ?? data.credits ?? data.creditsRemaining;
  
  return {
    ...data,
    credits: typeof creditsValue === 'number' ? creditsValue : 0
  };
};

export const checkHealth = async (): Promise<{ status: string }> => {
  const response = await fetch(`${getBaseUrl()}/api/v1/healthcheck`, { headers: getHeaders() });
  if (!response.ok) throw new Error('Health check failed');
  return response.json();
};

export const uploadFile = async (file: File): Promise<UploadResponse> => {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${getBaseUrl()}/api/v1/upload`, {
    method: 'POST',
    headers: {
      'Authorization': getHeaders().Authorization
      // Note: Don't set Content-Type header for FormData, browser sets it with boundary
    },
    body: formData,
  });

  if (!response.ok) throw new Error('File upload failed');
  return response.json();
};

export const generateMusicTrack = async (request: ChatRequest): Promise<ChatResponse> => {
  const response = await fetch(`${getBaseUrl()}/api/v1/chat`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(request),
  });
  
  if (!response.ok) {
    if (response.status === 402) throw new Error('Insufficient credits');
    if (response.status === 401) throw new Error('Unauthorized API Key');
    throw new Error('Failed to start music generation');
  }
  return response.json();
};

/**
 * Poll for general status, song title, and model text reply.
 */
export const getChatStatus = async (requestId: string): Promise<StatusResponse> => {
  const response = await fetch(`${getBaseUrl()}/api/v1/request/${requestId}/status`, {
    method: 'GET',
    headers: getHeaders(),
  });
  if (!response.ok) {
    if (response.status === 404) throw new Error('Request ID not found');
    if (response.status === 401) throw new Error('Unauthorized session during status check');
    throw new Error(`Failed to fetch chat status: ${response.status}`);
  }
  return response.json();
};

/**
 * Poll for final audio results (vocals/music audio URL).
 */
export const getAudioResult = async (requestId: string): Promise<PollingResponse> => {
  const response = await fetch(`${getBaseUrl()}/api/v1/polling/${requestId}`, {
    method: 'GET',
    headers: getHeaders(),
  });
  if (!response.ok) {
    if (response.status === 404) throw new Error('Audio result not found');
    if (response.status === 401) throw new Error('Unauthorized session during audio poll');
    throw new Error(`Failed to poll audio result: ${response.status}`);
  }
  return response.json();
};
