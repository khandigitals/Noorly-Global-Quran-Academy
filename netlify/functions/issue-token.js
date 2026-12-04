import { handleLiveTokenRequest } from './token.ts';

export async function handler(event) {
  return handleLiveTokenRequest(event);
}
