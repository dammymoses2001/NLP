export interface GlobbAccountBalance {
  balance: number;
  ledgerBalance: number;
  cashBackBalance: number;
}

export interface GlobbUser {
  id: number;
  fullName: string;
  phoneNumber: string;
  email: string;
  gender: string | null;
  avatar: string | null;
  isVerify: boolean;
  deviceId: string | null;
  fcmToken: string | null;
  platform: string;
  refererLink: string | null;
  walletId: string | null;
  invitedBy: string | null;
  isEmailVerify: boolean;
  isPhoneNumberVerify: boolean;
  isAccountLocked: boolean;
  reasonForAccountLock: string;
  address: string | null;
  localGovernment: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  dateOfBirth: string | null;
  role: string;
  isActive: boolean;
  currentSessionToken: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  referralCount: number;
  account_balance?: GlobbAccountBalance;
}

export interface GlobbLoginResponse {
  accessToken: string;
  sessionToken: string;
  authentication: {
    strategy: string;
    accessToken: string;
    payload: Record<string, unknown>;
  };
  user: GlobbUser & { password?: string; securityPin?: string };
}

export interface GlobbAuthSession {
  accessToken: string;
  sessionToken: string;
  user: GlobbUser;
  savedAt: number;
}
