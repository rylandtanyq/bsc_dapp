import {
  createElement,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ensureBscChain,
  formatAddress,
  getAccounts,
  getChainId,
  getEthereumProvider,
  getWalletErrorMessage,
  isBscChain,
  requestAccounts,
} from '../utils/wallet.js';
import { readStakeWalletData } from '../utils/stakehub.js';
import { writeAuthToken } from '../utils/authToken.js';
import { setAuthRefreshHandler } from '../utils/axios.js';
import {
  authenticateMemberOnce,
  getMemberAuthErrorMessage,
  readStoredMemberAuthRecord,
} from '../utils/member.js';

const WalletContext = createContext(null);

function useWalletController() {
  const [account, setAccount] = useState('');
  const [chainId, setChainId] = useState('');
  const [usdtBalance, setUsdtBalance] = useState('');
  const [ttBalance, setTtBalance] = useState('');
  const [associateAddress, setAssociateAddress] = useState('');
  const [providerReady, setProviderReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [memberAuth, setMemberAuth] = useState(null);
  const [memberAuthLoading, setMemberAuthLoading] = useState(false);
  const [memberAuthError, setMemberAuthError] = useState('');
  const [memberNeedsAssociateAddress, setMemberNeedsAssociateAddress] = useState(false);
  const authenticatedMemberAccountRef = useRef('');
  const memberAuthRequestIdRef = useRef(0);
  const walletDataRequestIdRef = useRef(0);

  const resetMemberAuth = useCallback(() => {
    authenticatedMemberAccountRef.current = '';
    memberAuthRequestIdRef.current += 1;
    setMemberAuth(null);
    setMemberAuthLoading(false);
    setMemberAuthError('');
    setMemberNeedsAssociateAddress(false);
    writeAuthToken('');
  }, []);

  const authenticateWalletMember = useCallback(async (
    provider,
    nextAccount,
    associatedValue = '',
    options = {},
  ) => {
    const normalizedAccount = String(nextAccount || '').trim();
    const normalizedAccountKey = normalizedAccount.toLowerCase();
    const normalizedAssociatedValue = String(associatedValue || '').trim();
    const forceRefresh = Boolean(options.forceRefresh);

    if (!provider || !normalizedAccountKey) {
      resetMemberAuth();
      return null;
    }

    if (!normalizedAssociatedValue && !forceRefresh) {
      const storedMemberAuth = readStoredMemberAuthRecord(normalizedAccount);

      if (storedMemberAuth?.token) {
        authenticatedMemberAccountRef.current = normalizedAccountKey;
        memberAuthRequestIdRef.current += 1;
        setMemberAuth(storedMemberAuth);
        setMemberAuthLoading(false);
        setMemberAuthError('');
        setMemberNeedsAssociateAddress(false);
        writeAuthToken(storedMemberAuth.token);
        return storedMemberAuth;
      }
    }

    if (
      !normalizedAssociatedValue &&
      !forceRefresh &&
      authenticatedMemberAccountRef.current === normalizedAccountKey
    ) {
      return null;
    }

    const requestId = memberAuthRequestIdRef.current + 1;
    memberAuthRequestIdRef.current = requestId;
    setMemberAuth(null);
    setMemberAuthLoading(true);
    setMemberAuthError('');
    writeAuthToken('');
    if (!normalizedAssociatedValue) {
      setMemberNeedsAssociateAddress(false);
    }

    try {
      const nextMemberAuth = await authenticateMemberOnce(provider, normalizedAccount, {
        associatedValue: normalizedAssociatedValue,
      });
      if (memberAuthRequestIdRef.current !== requestId) {
        return null;
      }

      if (nextMemberAuth?.needsAssociatedValue) {
        authenticatedMemberAccountRef.current = '';
        setMemberAuth(nextMemberAuth);
        setMemberNeedsAssociateAddress(true);
        return nextMemberAuth;
      }

      authenticatedMemberAccountRef.current = normalizedAccountKey;
      setMemberAuth(nextMemberAuth);
      setMemberNeedsAssociateAddress(false);
      writeAuthToken(nextMemberAuth?.token || '');
      return nextMemberAuth;
    } catch (authError) {
      if (memberAuthRequestIdRef.current !== requestId) {
        return null;
      }

      authenticatedMemberAccountRef.current = '';
      setMemberAuth(null);
      setMemberNeedsAssociateAddress(Boolean(normalizedAssociatedValue));
      const errorMessage = getMemberAuthErrorMessage(authError);
      setMemberAuthError(errorMessage);
      setError(errorMessage);
      if (options.throwOnError) {
        throw authError;
      }
      return null;
    } finally {
      if (memberAuthRequestIdRef.current === requestId) {
        setMemberAuthLoading(false);
      }
    }
  }, [resetMemberAuth]);

  const loadWalletData = useCallback(async (provider, nextAccount) => {
    const requestId = walletDataRequestIdRef.current + 1;
    walletDataRequestIdRef.current = requestId;

    if (!provider || !nextAccount) {
      setUsdtBalance('');
      setTtBalance('');
      setAssociateAddress('');
      resetMemberAuth();
      return;
    }

    setLoading(true);
    setError('');

    try {
      const walletData = await readStakeWalletData(provider, nextAccount);
      if (walletDataRequestIdRef.current !== requestId) {
        return;
      }

      setUsdtBalance(walletData.usdtBalance);
      setTtBalance(walletData.ttBalance);
      setAssociateAddress(walletData.associateAddress);

      void authenticateWalletMember(provider, nextAccount);
    } catch (walletError) {
      if (walletDataRequestIdRef.current === requestId) {
        setError(getWalletErrorMessage(walletError));
      }
    } finally {
      if (walletDataRequestIdRef.current === requestId) {
        setLoading(false);
      }
    }
  }, [
    authenticateWalletMember,
    resetMemberAuth,
  ]);

  const loadConnectedWallet = useCallback(async () => {
    const provider = getEthereumProvider();
    setProviderReady(Boolean(provider));

    if (!provider) {
      walletDataRequestIdRef.current += 1;
      setAccount('');
      setChainId('');
      setUsdtBalance('');
      setTtBalance('');
      setAssociateAddress('');
      resetMemberAuth();
      return;
    }

    try {
      const [accounts, nextChainId] = await Promise.all([
        getAccounts(provider),
        getChainId(provider),
      ]);
      const nextAccount = accounts?.[0] || '';

      setAccount(nextAccount);
      setChainId(nextChainId);

      if (nextAccount && isBscChain(nextChainId)) {
        await loadWalletData(provider, nextAccount);
      } else {
        walletDataRequestIdRef.current += 1;
        setUsdtBalance('');
        setTtBalance('');
        setAssociateAddress('');
        resetMemberAuth();
      }
    } catch (walletError) {
      setError(getWalletErrorMessage(walletError));
    }
  }, [loadWalletData, resetMemberAuth]);

  const connect = useCallback(async () => {
    const provider = getEthereumProvider();
    setProviderReady(Boolean(provider));

    if (!provider) {
      setError('请在钱包内打开 DApp, 或安装支持 EIP-1193 的钱包');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const accounts = await requestAccounts(provider);
      const nextAccount = accounts?.[0] || '';

      if (!nextAccount) {
        walletDataRequestIdRef.current += 1;
        setAccount('');
        setUsdtBalance('');
        setTtBalance('');
        setAssociateAddress('');
        resetMemberAuth();
        setError('没有获取到钱包地址');
        return;
      }

      const nextChainId = await ensureBscChain(provider);

      setAccount(nextAccount);
      setChainId(nextChainId);

      if (isBscChain(nextChainId)) {
        await loadWalletData(provider, nextAccount);
      } else {
        walletDataRequestIdRef.current += 1;
        setUsdtBalance('');
        setTtBalance('');
        setAssociateAddress('');
        resetMemberAuth();
      }
    } catch (walletError) {
      setError(getWalletErrorMessage(walletError));
    } finally {
      setLoading(false);
    }
  }, [loadWalletData, resetMemberAuth]);

  const refresh = useCallback(async () => {
    await loadConnectedWallet();
  }, [loadConnectedWallet]);

  const authenticateMemberWithAssociateAddress = useCallback(async (associatedValue) => {
    const provider = getEthereumProvider();
    return authenticateWalletMember(provider, account, associatedValue, {
      throwOnError: true,
    });
  }, [account, authenticateWalletMember]);

  const refreshMemberAuthToken = useCallback(async () => {
    const provider = getEthereumProvider();
    const nextMemberAuth = await authenticateWalletMember(provider, account, '', {
      throwOnError: true,
      forceRefresh: true,
    });
    const token = nextMemberAuth?.token || '';

    if (!token) {
      throw new Error('登录已过期，请重新登录');
    }

    return token;
  }, [account, authenticateWalletMember]);

  useEffect(() => {
    setAuthRefreshHandler(refreshMemberAuthToken);

    return () => {
      setAuthRefreshHandler(null);
    };
  }, [refreshMemberAuthToken]);

  useEffect(() => {
    const provider = getEthereumProvider();
    const timer = window.setTimeout(() => {
      void connect();
    }, 0);

    if (!provider?.on) {
      return () => {
        window.clearTimeout(timer);
      };
    }

    const handleWalletChange = () => {
      loadConnectedWallet();
    };

    provider.on('accountsChanged', handleWalletChange);
    provider.on('chainChanged', handleWalletChange);

    return () => {
      window.clearTimeout(timer);
      provider.removeListener?.('accountsChanged', handleWalletChange);
      provider.removeListener?.('chainChanged', handleWalletChange);
    };
  }, [connect, loadConnectedWallet]);

  return useMemo(
    () => ({
      account,
      chainId,
      shortAccount: formatAddress(account),
      isConnected: Boolean(account),
      isBsc: isBscChain(chainId),
      providerReady,
      usdtBalance,
      ttBalance,
      associateAddress,
      memberAuth,
      memberAuthLoading,
      memberAuthError,
      memberNeedsAssociateAddress,
      loading,
      error,
      connect,
      refresh,
      authenticateMemberWithAssociateAddress,
    }),
    [
      account,
      chainId,
      providerReady,
      usdtBalance,
      ttBalance,
      associateAddress,
      memberAuth,
      memberAuthLoading,
      memberAuthError,
      memberNeedsAssociateAddress,
      loading,
      error,
      connect,
      refresh,
      authenticateMemberWithAssociateAddress,
    ],
  );
}

export function WalletProvider({ children }) {
  const value = useWalletController();
  return createElement(WalletContext.Provider, { value }, children);
}

export function useWallet() {
  const context = useContext(WalletContext);

  if (!context) {
    throw new Error('useWallet must be used within a WalletProvider');
  }

  return context;
}
