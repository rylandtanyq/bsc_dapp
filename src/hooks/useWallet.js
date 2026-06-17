import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ensureBscChain,
  formatAddress,
  getAccounts,
  getChainId,
  getEthereumProvider,
  getWalletErrorMessage,
  isBscChain,
  readTokenBalance,
  requestAccounts,
} from '../utils/wallet.js';

export function useWallet() {
  const [account, setAccount] = useState('');
  const [chainId, setChainId] = useState('');
  const [usdtBalance, setUsdtBalance] = useState('');
  const [providerReady, setProviderReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadUsdtBalance = useCallback(async (provider, nextAccount) => {
    if (!provider || !nextAccount) {
      setUsdtBalance('');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const balance = await readTokenBalance(provider, nextAccount);
      setUsdtBalance(balance.formatted);
    } catch (walletError) {
      setError(getWalletErrorMessage(walletError));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadConnectedWallet = useCallback(async () => {
    const provider = getEthereumProvider();
    setProviderReady(Boolean(provider));

    if (!provider) {
      setAccount('');
      setChainId('');
      setUsdtBalance('');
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
        await loadUsdtBalance(provider, nextAccount);
      } else {
        setUsdtBalance('');
      }
    } catch (walletError) {
      setError(getWalletErrorMessage(walletError));
    }
  }, [loadUsdtBalance]);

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
        setAccount('');
        setUsdtBalance('');
        setError('没有获取到钱包地址');
        return;
      }

      const nextChainId = await ensureBscChain(provider);

      setAccount(nextAccount);
      setChainId(nextChainId);

      if (isBscChain(nextChainId)) {
        const balance = await readTokenBalance(provider, nextAccount);
        setUsdtBalance(balance.formatted);
      } else {
        setUsdtBalance('');
      }
    } catch (walletError) {
      setError(getWalletErrorMessage(walletError));
    } finally {
      setLoading(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    await loadConnectedWallet();
  }, [loadConnectedWallet]);

  useEffect(() => {
    const provider = getEthereumProvider();
    const timer = window.setTimeout(() => {
      loadConnectedWallet();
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
  }, [loadConnectedWallet]);

  return useMemo(
    () => ({
      account,
      chainId,
      shortAccount: formatAddress(account),
      isConnected: Boolean(account),
      isBsc: isBscChain(chainId),
      providerReady,
      usdtBalance,
      loading,
      error,
      connect,
      refresh,
    }),
    [
      account,
      chainId,
      providerReady,
      usdtBalance,
      loading,
      error,
      connect,
      refresh,
    ],
  );
}
