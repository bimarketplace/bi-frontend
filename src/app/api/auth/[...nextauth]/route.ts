import NextAuth, { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import GoogleProvider from 'next-auth/providers/google';
import axios, { type AxiosResponse } from 'axios';

declare module 'next-auth' {
  interface Session {
    access_token?: string;
    user?: any;
    error?: string;
  }
}

const BACKEND_ACCESS_TOKEN_LIFETIME = 55 * 60; // 55 minutes, slightly less than backend 60m
const BACKEND_REFRESH_TOKEN_LIFETIME = 30 * 24 * 60 * 60; // 30 days
const BACKEND_REFRESH_COOKIE_NAME = 'my-app-refresh';

interface BackendAuthResponse {
  access?: string;
  access_token?: string;
  refresh?: string;
  refresh_token?: string;
  token?: string;
  user?: {
    id?: number | string;
    pk?: number | string;
    [key: string]: unknown;
  };
}

const getBackendRefreshToken = (
  response: AxiosResponse<BackendAuthResponse>,
): string | undefined => {
  const bodyToken = response.data?.refresh || response.data?.refresh_token;
  if (typeof bodyToken === 'string' && bodyToken.length > 0) return bodyToken;

  const setCookie = response.headers['set-cookie'];
  const cookieHeaders = Array.isArray(setCookie)
    ? setCookie
    : typeof setCookie === 'string'
      ? [setCookie]
      : [];
  const cookiePrefix = `${BACKEND_REFRESH_COOKIE_NAME}=`;
  const refreshCookie = cookieHeaders.find((cookie) => cookie.startsWith(cookiePrefix));
  if (!refreshCookie) return undefined;

  const cookieValue = refreshCookie.slice(cookiePrefix.length).split(';', 1)[0];
  try {
    return decodeURIComponent(cookieValue);
  } catch {
    return undefined;
  }
};

const getCurrentEpochTime = () => {
  return Math.floor(new Date().getTime() / 1000);
};

const SIGN_IN_HANDLERS: Record<string, (user: any, account: any) => Promise<boolean>> = {
  credentials: async () => true,
      google: async (user, account) => {
    try {
      // Prefer access_token over id_token for allauth compatibility
      const token = (account && (account.access_token || account.id_token)) as string | undefined;
      if (!token) {
        console.error('Google sign-in: no provider token was returned.');
        return false;
      }
      const tokenType = account?.access_token ? 'access_token' : 'id_token';
      const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'https://bi-backend-1tf6.onrender.com';
      const googleUrl = `${baseUrl}/google/`;

      console.log('Google sign-in: sending token to backend', {
        url: googleUrl,
        tokenType,
        tokenLength: token.length,
      });
      const response = await axios.post<BackendAuthResponse>(googleUrl, {
        access_token: token,
      });
      const refreshToken = getBackendRefreshToken(response);
      if (!refreshToken) {
        console.error('Google sign-in: backend did not issue a refresh token.');
        return false;
      }
      const data = response.data;
      data.refresh = refreshToken;
      if (data && !data.user && (data.access || data.access_token)) {
        try {
          const userUrl = `${baseUrl}/auth/user/`;
          const userResponse = await axios.get(userUrl, {
            headers: { Authorization: `Bearer ${data.access || data.access_token}` }
          });
          data.user = userResponse.data;
        } catch (e) {
          console.error('Failed to fetch user profile during google sign-in', e);
        }
      }
      account.meta = data;
      return true;
    } catch (error: any) {
      console.error('Google sign-in error:', {
        message: error.message,
        status: error.response?.status,
        statusText: error.response?.statusText,
        data: error.response?.data,
      });
      return false;
    }
  },
};

const SIGN_IN_PROVIDERS = Object.keys(SIGN_IN_HANDLERS);

const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: {
    strategy: 'jwt',
    maxAge: BACKEND_REFRESH_TOKEN_LIFETIME,
  },
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        username: { label: 'Username', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        try {
          const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'https://bi-backend-1tf6.onrender.com';
          const loginUrl = `${baseUrl}/auth/login/`;

          console.log('Credentials login: sending to', { url: loginUrl });
          const response = await axios<BackendAuthResponse>({
            method: 'post',
            url: loginUrl,
            data: {
              email: credentials?.username,
              password: credentials?.password,
            },
          });
          const data = response.data;
          const refreshToken = getBackendRefreshToken(response);
          if (!refreshToken) {
            throw new Error('The sign-in service did not issue a refresh token.');
          }
          data.refresh = refreshToken;

          if (data && !data.user && (data.access || data.access_token)) {
            try {
              const userUrl = `${baseUrl}/auth/user/`;
              const userResponse = await axios.get(userUrl, {
                headers: { Authorization: `Bearer ${data.access || data.access_token}` }
              });
              data.user = userResponse.data;
            } catch (e) {
              console.error('Failed to fetch user profile during login', e);
            }
          }

          const userId = data.user?.id ?? data.user?.pk;
          if (userId === undefined) {
            throw new Error('The sign-in service did not return a user profile.');
          }
          return { ...data, id: String(userId) };
        } catch (error: any) {
          console.error('Credentials login error:', {
            message: error.message,
            status: error.response?.status,
            data: error.response?.data,
          });
          
          // Extract detailed error message from backend
          const backendError = error.response?.data;
          let errorMessage = 'Invalid email or password';
          
          if (backendError) {
              if (typeof backendError === 'string') {
                  errorMessage = backendError;
              } else if (backendError.non_field_errors) {
                  errorMessage = backendError.non_field_errors[0];
              } else if (backendError.detail) {
                  errorMessage = backendError.detail;
              } else if (backendError.message) {
                  errorMessage = backendError.message;
              } else if (typeof backendError === 'object') {
                  // Catch any other field-specific errors
                  const firstError = Object.values(backendError)[0];
                  if (Array.isArray(firstError)) {
                      errorMessage = firstError[0];
                  } else if (typeof firstError === 'string') {
                      errorMessage = firstError;
                  }
              }
          }
          
          throw new Error(errorMessage);
        }
      },
    }),
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
      authorization: {
        params: {
          access_type: 'offline',
          response_type: 'code',
          scope: 'openid email profile',
        },
      },
    }),
  ],
  callbacks: {
    async signIn({ account }) {
      if (!account || !SIGN_IN_PROVIDERS.includes(account.provider)) {
        console.error('signIn: unsupported provider or missing account.');
        return '/auth/login?error=unsupported_provider';
      }

      try {
        const ok = await SIGN_IN_HANDLERS[account.provider](null, account);
        if (ok) return true;
        console.error('signIn: provider handler returned false', { provider: account.provider });
        return '/auth/login?error=provider_signin_failed';
      } catch (err) {
        console.error('signIn: handler threw', {
          provider: account.provider,
          message: err instanceof Error ? err.message : 'Unknown sign-in error.',
        });
        return '/auth/login?error=provider_exception';
      }
    },
    async jwt({ token, user, account }) {
      if (user && account) {
        const backendResponse = account.provider === 'credentials' ? user : account.meta;
        const response = backendResponse as any;
        console.log('JWT Callback: processing backend response', { provider: account.provider, keys: Object.keys(response) });

        token.user = response.user;
        // Handle different token field names from backend
        token.access_token = response.access || response.access_token || response.token;
        token.refresh_token = response.refresh || response.refresh_token;

        token.ref = getCurrentEpochTime() + BACKEND_ACCESS_TOKEN_LIFETIME;
        return token;
      }

      // Refresh token if expired
      if (getCurrentEpochTime() > (token.ref as number)) {
        try {
          const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'https://bi-backend-1tf6.onrender.com';
          const refreshUrl = `${baseUrl}/auth/token/refresh/`;

          console.log('Token refresh: sending to', { url: refreshUrl });
          const response = await axios({
            method: 'post',
            url: refreshUrl,
            data: { refresh: token.refresh_token },
          });
          token.access_token = response.data.access || response.data.access_token || response.data.token;
          if (typeof token.access_token !== 'string') {
            throw new Error('Token refresh response did not include an access token.');
          }
          token.refresh_token = response.data.refresh || response.data.refresh_token || token.refresh_token;
          token.ref = getCurrentEpochTime() + BACKEND_ACCESS_TOKEN_LIFETIME;
          delete token.error;
          console.log('Token refresh: success');
          return token;
        } catch (error: any) {
          console.error('Error refreshing access token:', {
            message: error.message,
            status: error.response?.status,
          });
          const isRefreshTokenRejected = [400, 401].includes(error.response?.status);
          return {
            ...token,
            error: isRefreshTokenRejected
              ? 'RefreshAccessTokenError'
              : 'RefreshAccessTokenRetry',
          };
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (token) {
        const tokenUser = (token.user as any) || {};

        session.user = {
          ...session.user,
          ...tokenUser,
          name: tokenUser.name || [tokenUser.first_name, tokenUser.last_name].filter(Boolean).join(' ') || tokenUser.username,
        } as any;

        session.access_token = token.access_token as string;
        session.error = token.error as string;
      }
      return session;
    },
  },
};

const handler = NextAuth(authOptions);
export { handler as GET, handler as POST };
