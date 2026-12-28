/** Single composition root: the app talks to its own API routes. */
import { ApiChatService } from "./api/chat-service";
import { apiAuthService } from "./api/auth";
import { apiCommerceService, apiRecommendationService, apiSupportService, apiUserProfileService } from "./api/data-services";
import { LiveVoiceService } from "./api/live-voice";
import { MockChatService } from "./mock/chat-service";
import { MockVoiceService } from "./mock/voice-service";
import type * as contracts from "./types";

export const chatService: contracts.ChatService = new ApiChatService(new MockChatService());
// Real speech first; the scripted sample takes over where the browser cannot listen.
export const voiceService: contracts.VoiceService = new LiveVoiceService(chatService, new MockVoiceService());
export const userProfileService: contracts.UserProfileService = apiUserProfileService;
export const authService: contracts.AuthService = apiAuthService;
export const recommendationService: contracts.RecommendationService = apiRecommendationService;
export const commerceService: contracts.CommerceService = apiCommerceService;
export const supportService: contracts.SupportService = apiSupportService;
