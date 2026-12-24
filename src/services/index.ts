/** Single composition root: replace a mock here to plug in a real API. */
import { ApiChatService } from "./api/chat-service";
import { MockChatService } from "./mock/chat-service";
import {
  mockAuthService,
  mockCommerceService,
  mockRecommendationService,
  mockSupportService,
  mockUserProfileService,
} from "./mock/data-services";
import { MockVoiceService } from "./mock/voice-service";
import type * as contracts from "./types";

export const chatService: contracts.ChatService = new ApiChatService(new MockChatService());
export const voiceService: contracts.VoiceService = new MockVoiceService();
export const userProfileService: contracts.UserProfileService = mockUserProfileService;
export const authService: contracts.AuthService = mockAuthService;
export const recommendationService: contracts.RecommendationService = mockRecommendationService;
export const commerceService: contracts.CommerceService = mockCommerceService;
export const supportService: contracts.SupportService = mockSupportService;
