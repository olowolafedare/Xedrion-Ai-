export type Source = { title: string; url: string; snippet?: string; datePublished?: string };
export type ResponseMode = 'normal' | 'essay' | 'article' | 'report' | 'business_proposal' | 'professional_letter' | 'code';
export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: Source[];
  imageUrl?: string;
  responseMode?: ResponseMode;
  feedback?: 'helpful' | 'needs_work';
  error?: boolean;
};
export type ChatItem = { id: string; title: string; updated_at?: string };
