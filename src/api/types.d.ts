export interface CreateUserRequest {
  username: string;
  email: string;
  password?: string;
  plan?: string;
}

export interface CreateUserResponse {
  user: {
    id: string;
    email: string;
    plan: string;
    creditsRemaining: number;
  };
}

export interface CreateApiKeyRequest {
  user_id?: string;
  email?: string;
}

export interface CreateApiKeyResponse {
  api_key: string;
  status?: string;
}

export interface GetCreditsResponse {
  credits_remaining?: number;
  creditsRemaining?: number;
  credits?: number;
}

export interface ChatRequest {
  project_id?: string;
  prompt: string;
  images?: string[];
  audios?: string[];
  videos?: string[];
  documents?: string[];
  vo?: boolean; // Vocals enabled?
}

export interface ChatResponse {
  request_id: string;
  status: string;
}

export interface StatusResponse {
  request_id: string;
  status: 'processing' | 'completed' | 'failed';
  response_type: 'generation' | 'extension' | 'edit' | 'text' | null;
  model_response: string | null;
  song_title: string | null;
  final_request_id: string | null;
  error_message?: string;
}

export interface PollingResponse {
  request_id: string;
  status: 'processing' | 'completed' | 'failed';
  response_type: 'generation' | 'extension' | 'edit' | 'text' | null;
  model_response: string | null;
  song_title: string | null;
  audio_url: string | null;
  streaming?: {
    completed_at?: string;
    final_audio_url?: string;
    stream_url?: string;
  };
  streaming_url: string | null;
  error_message?: string;
  created_at?: string;
  updated_at?: string;
}

export interface UploadResponse {
  success: boolean;
  data: {
    fileName: string;
    originalName: string;
    mimeType: string;
    size: number;
    url: string;
    gsutilUri: string;
    uploadedAt: string;
  };
  metadata?: {
    user_id: string;
    credits_used: number;
  };
}
