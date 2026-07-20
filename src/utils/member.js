import { isAddress } from 'ethers';
import {
  enroll,
  isEnrolledAddress,
  singIn,
} from './axios_url.js';

const MEMBER_AUTH_STORAGE_PREFIX = 'member-auth:';
const ASSOCIATE_CONFIRM_STORAGE_PREFIX = 'stake-associate-confirmed:';
const TOP_ASSOCIATE_VALUE = '888888';
const INVITE_CODE_PATTERN = /^[a-z0-9]{4,32}$/iu;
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

export function normalizeAssociatedValue(value) {
  const nextValue = String(value || '').trim();
  if (!nextValue) return '';
  if (nextValue === TOP_ASSOCIATE_VALUE) return nextValue;
  if (INVITE_CODE_PATTERN.test(nextValue)) return nextValue;
  return isAddress(nextValue) ? nextValue : '';
}

function getAssociatedValueType(value) {
  const nextValue = normalizeAssociatedValue(value);
  if (!nextValue) return '';
  return isAddress(nextValue) ? 'address' : 'code';
}

function createEnrollPayload(walletAddress, signature, associatedValue) {
  const normalizedAssociatedValue = normalizeAssociatedValue(associatedValue);
  const payload = {
    walletAddress,
    associatedValue: normalizedAssociatedValue,
    signature,
  };

  if (getAssociatedValueType(normalizedAssociatedValue) === 'address') {
    return {
      ...payload,
      associatedAddress: normalizedAssociatedValue,
      associateAddress: normalizedAssociatedValue,
    };
  }

  return {
    ...payload,
    inviteCode: normalizedAssociatedValue,
    code: normalizedAssociatedValue,
  };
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
    error?.response?.data?.errInfo ||
    error?.errInfo ||
    error?.message ||
    '用户注册或登录失败，请稍后重试'
  );
}

function unwrapMemberApiResult(value, fallbackMessage) {
  if (value?.code !== undefined && Number(value.code) !== 0) {
    throw new Error(value?.errInfo || value?.message || value?.msg || fallbackMessage);
  }

  return value?.result ?? value;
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

export function readStoredMemberAuthRecord(walletAddress) {
  if (typeof window === 'undefined') {
    return null;
  }

  const normalizedAddress = getNormalizedAddress(walletAddress);
  if (!normalizedAddress) {
    return null;
  }

  try {
    const rawValue = window.localStorage.getItem(getMemberAuthStorageKey(normalizedAddress));
    if (!rawValue) {
      return null;
    }

    const parsedValue = JSON.parse(rawValue);
    const storedAddress = getNormalizedAddress(parsedValue?.walletAddress);
    const token = readTokenFromSignInResult(parsedValue?.token || parsedValue?.signInResult);

    if (
      !storedAddress ||
      storedAddress.toLowerCase() !== normalizedAddress.toLowerCase() ||
      !token
    ) {
      return null;
    }

    return {
      walletAddress: storedAddress,
      token,
      signInResult: parsedValue?.signInResult ?? null,
      signedInAt: Number(parsedValue?.signedInAt || 0),
      needsAssociatedValue: false,
      restored: true,
    };
  } catch {
    return null;
  }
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
    return normalizeAssociatedValue(parsedValue?.value);
  } catch {
    return '';
  }
}

export function writeStoredAssociateAddress(walletAddress, associateAddress) {
  if (typeof window === 'undefined') {
    return;
  }

  const normalizedWalletAddress = getNormalizedAddress(walletAddress);
  const normalizedAssociateAddress = normalizeAssociatedValue(associateAddress);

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
  const associatedValue = normalizeAssociatedValue(options.associatedValue);
  if (!normalizedAddress) {
    throw new Error('没有获取到钱包地址');
  }

  const enrolledResult = await isEnrolledAddress(normalizedAddress);
  const enrolledPayload = unwrapMemberApiResult(enrolledResult, '用户注册状态读取失败');
  const enrolled = readEnrolledFlag(enrolledPayload) === true;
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
    enrollResult = await enroll(createEnrollPayload(normalizedAddress, signature, associatedValue));
    unwrapMemberApiResult(enrollResult, '用户注册失败');
  }

  const signInResult = await singIn({
    walletAddress: normalizedAddress,
    signature,
  });
  const signInPayload = unwrapMemberApiResult(signInResult, '用户登录失败');
  const token = readTokenFromSignInResult(signInPayload) || readTokenFromSignInResult(signInResult);

  if (!token) {
    throw new Error('用户登录失败：没有获取到登录凭证');
  }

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
