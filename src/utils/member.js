import { isAddress } from 'ethers';
import { writeAuthToken } from './authToken.js';
import {
  enroll,
  isEnrolledAddress,
  singIn,
} from './axios_url.js';

const MEMBER_AUTH_STORAGE_PREFIX = 'member-auth:';
const ASSOCIATE_CONFIRM_STORAGE_PREFIX = 'stake-associate-confirmed:';
const memberAuthPromiseMap = new Map();

function getNormalizedAddress(address) {
  return String(address || '').trim();
}

function getMemberAuthStorageKey(walletAddress) {
  return `${MEMBER_AUTH_STORAGE_PREFIX}${getNormalizedAddress(walletAddress).toLowerCase()}`;
}

function getAssociateConfirmStorageKey(walletAddress) {
  return `${ASSOCIATE_CONFIRM_STORAGE_PREFIX}${getNormalizedAddress(walletAddress).toLowerCase()}`;
}

function normalizeAssociateAddress(value) {
  const nextValue = String(value || '').trim();
  if (!nextValue) return '';
  return isAddress(nextValue) ? nextValue : '';
}

function parseBooleanLike(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  if (typeof value !== 'string') return null;

  const normalizedValue = value.trim().toLowerCase();
  if (['true', '1', 'yes', 'y', 'registered', 'enrolled'].includes(normalizedValue)) {
    return true;
  }
  if (['false', '0', 'no', 'n', ''].includes(normalizedValue)) {
    return false;
  }

  return null;
}

function readEnrolledFlag(value) {
  const booleanValue = parseBooleanLike(value);
  if (booleanValue !== null) return booleanValue;

  if (!value || typeof value !== 'object') {
    return null;
  }

  const candidateKeys = [
    'result',
    'data',
    'isEnrolled',
    'isEnrolledAddress',
    'enrolled',
    'registered',
    'isRegistered',
    'exists',
  ];

  for (const key of candidateKeys) {
    if (Object.prototype.hasOwnProperty.call(value, key)) {
      const nestedValue = readEnrolledFlag(value[key]);
      if (nestedValue !== null) return nestedValue;
    }
  }

  return null;
}

function readTokenFromSignInResult(value) {
  if (typeof value === 'string') {
    return value.trim();
  }

  if (!value || typeof value !== 'object') {
    return '';
  }

  const candidateKeys = [
    'result',
    'token',
    'accessToken',
    'access_token',
    'jwt',
  ];

  for (const key of candidateKeys) {
    if (Object.prototype.hasOwnProperty.call(value, key)) {
      const token = readTokenFromSignInResult(value[key]);
      if (token) return token;
    }
  }

  return '';
}

export function getMemberSignatureMessage(walletAddress) {
  return getNormalizedAddress(walletAddress);
}

export async function requestMemberSignature(provider, walletAddress) {
  const normalizedAddress = getNormalizedAddress(walletAddress);
  if (!provider || !normalizedAddress) {
    throw new Error('没有获取到钱包地址');
  }

  return provider.request({
    method: 'personal_sign',
    params: [getMemberSignatureMessage(normalizedAddress), normalizedAddress],
  });
}

export function getMemberAuthErrorMessage(error) {
  const code = Number(error?.code || error?.data?.originalError?.code);
  if (code === 4001) return '用户取消了钱包签名';
  if (code === -32002) return '钱包签名请求已打开，请在钱包里确认';

  return (
    error?.response?.data?.message ||
    error?.response?.data?.msg ||
    error?.message ||
    '用户注册或登录失败，请稍后重试'
  );
}

export function writeMemberAuthRecord(walletAddress, signInResult, token = '') {
  if (typeof window === 'undefined') {
    return;
  }

  const normalizedAddress = getNormalizedAddress(walletAddress);
  if (!normalizedAddress) {
    return;
  }

  window.localStorage.setItem(
    getMemberAuthStorageKey(normalizedAddress),
    JSON.stringify({
      walletAddress: normalizedAddress,
      token,
      signInResult,
      signedInAt: Date.now(),
    }),
  );
}

export function readStoredAssociateAddress(walletAddress) {
  if (typeof window === 'undefined') {
    return '';
  }

  const normalizedAddress = getNormalizedAddress(walletAddress);
  if (!normalizedAddress) {
    return '';
  }

  try {
    const rawValue = window.localStorage.getItem(getAssociateConfirmStorageKey(normalizedAddress));
    if (!rawValue) {
      return '';
    }

    const parsedValue = JSON.parse(rawValue);
    return normalizeAssociateAddress(parsedValue?.value);
  } catch {
    return '';
  }
}

export function writeStoredAssociateAddress(walletAddress, associateAddress) {
  if (typeof window === 'undefined') {
    return;
  }

  const normalizedWalletAddress = getNormalizedAddress(walletAddress);
  const normalizedAssociateAddress = normalizeAssociateAddress(associateAddress);

  if (!normalizedWalletAddress || !normalizedAssociateAddress) {
    return;
  }

  window.localStorage.setItem(
    getAssociateConfirmStorageKey(normalizedWalletAddress),
    JSON.stringify({
      confirmed: true,
      value: normalizedAssociateAddress,
    }),
  );
}

export async function authenticateMember(provider, walletAddress, options = {}) {
  const normalizedAddress = getNormalizedAddress(walletAddress);
  const associatedValue = String(options.associatedValue || '').trim();
  if (!normalizedAddress) {
    throw new Error('没有获取到钱包地址');
  }

  const enrolledResult = await isEnrolledAddress(normalizedAddress);
  const enrolled = readEnrolledFlag(enrolledResult) === true;
  if (!enrolled && !associatedValue) {
    return {
      walletAddress: normalizedAddress,
      enrolled,
      enrolledResult,
      enrollResult: null,
      signInResult: null,
      needsAssociatedValue: true,
    };
  }

  const signature = await requestMemberSignature(provider, normalizedAddress);
  let enrollResult = null;

  if (!enrolled) {
    enrollResult = await enroll({
      walletAddress: normalizedAddress,
      associatedValue: "888888",
      signature,
    });
  }

  const signInResult = await singIn({
    walletAddress: normalizedAddress,
    signature,
  });
  const token = readTokenFromSignInResult(signInResult);

  writeAuthToken(token);
  writeMemberAuthRecord(normalizedAddress, signInResult, token);

  return {
    walletAddress: normalizedAddress,
    enrolled,
    enrolledResult,
    enrollResult,
    signInResult,
    token,
    needsAssociatedValue: false,
  };
}

export function authenticateMemberOnce(provider, walletAddress, options = {}) {
  const normalizedAddress = getNormalizedAddress(walletAddress);
  const associatedValue = String(options.associatedValue || '').trim();
  const cacheKey = `${normalizedAddress.toLowerCase()}:${associatedValue.toLowerCase()}`;

  if (!normalizedAddress) {
    return Promise.resolve(null);
  }

  const existingPromise = memberAuthPromiseMap.get(cacheKey);
  if (existingPromise) {
    return existingPromise;
  }

  const nextPromise = authenticateMember(provider, normalizedAddress, {
    ...options,
    associatedValue,
  }).finally(() => {
    memberAuthPromiseMap.delete(cacheKey);
  });
  memberAuthPromiseMap.set(cacheKey, nextPromise);

  return nextPromise;
}
