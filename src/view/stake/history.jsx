import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useWallet } from '../../hooks/useWallet.js';
import { readStakeOrders } from '../../utils/stakehub.js';
import {
  getEthereumProvider,
  getWalletErrorMessage,
} from '../../utils/wallet.js';
import Styles from './history.module.scss';

function StakeHistoryPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const {
    account,
    shortAccount,
    isBsc,
    loading: walletLoading,
    connect,
  } = useWallet();

  const loadOrders = useCallback(async () => {
    if (!account) {
      setOrders([]);
      setError('');
      return;
    }

    if (!isBsc) {
      setOrders([]);
      setError('请切换到 BSC 后查看记录');
      return;
    }

    const provider = getEthereumProvider();
    if (!provider) {
      setOrders([]);
      setError('请在钱包内打开 DApp, 或安装支持 EIP-1193 的钱包');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const nextOrders = await readStakeOrders(provider, account);
      setOrders(nextOrders);
    } catch (historyError) {
      setError(getWalletErrorMessage(historyError));
    } finally {
      setLoading(false);
    }
  }, [account, isBsc]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadOrders();
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [loadOrders]);

  const handleAction = async () => {
    if (!account || !isBsc) {
      await connect();
      return;
    }

    await loadOrders();
  };

  const actionText = account
    ? isBsc
      ? loading
        ? '刷新中'
        : '刷新记录'
      : '切换BSC'
    : '连接钱包';

  return (
    <div className={Styles.page}>
      <div className={Styles.header}>
        <button
          type="button"
          className={Styles.back_button}
          onClick={() => navigate('/stake')}
        >
          返回
        </button>
        <div className={Styles.header_text}>
          <p className={Styles.title}>质押记录</p>
          <p className={Styles.subtitle}>{shortAccount || '未连接钱包'}</p>
        </div>
        <button
          type="button"
          className={Styles.action_button}
          onClick={handleAction}
          disabled={walletLoading || loading}
        >
          {actionText}
        </button>
      </div>

      {error && <p className={Styles.error}>{error}</p>}

      <div className={Styles.summary}>
        <div className={Styles.summary_item}>
          <span>订单数</span>
          <strong>{orders.length}</strong>
        </div>
        <div className={Styles.summary_item}>
          <span>记录范围</span>
          <strong>当前钱包</strong>
        </div>
      </div>

      {!account && !walletLoading && (
        <div className={Styles.empty_state}>
          <p>连接钱包后可以查看自己的质押记录。</p>
        </div>
      )}

      {account && isBsc && !loading && orders.length === 0 && (
        <div className={Styles.empty_state}>
          <p>暂时还没有质押记录。</p>
        </div>
      )}

      {loading && (
        <div className={Styles.empty_state}>
          <p>正在读取链上记录...</p>
        </div>
      )}

      <div className={Styles.list}>
        {orders.map((order) => (
          <article className={Styles.card} key={order.orderNo}>
            <div className={Styles.card_head}>
              <div>
                <p className={Styles.label}>订单号</p>
                <p className={Styles.value}>#{order.orderNo}</p>
              </div>
              <span
                className={`${Styles.status} ${
                  order.redeemStatus === 1 ? Styles.done : ''
                }`}
              >
                {order.statusText}
              </span>
            </div>

            <div className={Styles.grid}>
              <div>
                <p className={Styles.label}>质押币种</p>
                <p className={Styles.value}>{order.tokenSymbol}</p>
              </div>
              <div>
                <p className={Styles.label}>质押金额</p>
                <p className={Styles.value}>
                  {order.stakeAmount} {order.tokenSymbol}
                </p>
              </div>
              <div>
                <p className={Styles.label}>锁仓周期</p>
                <p className={Styles.value}>{order.stakeDays} 天</p>
              </div>
              <div>
                <p className={Styles.label}>状态</p>
                <p className={Styles.value}>{order.statusText}</p>
              </div>
            </div>

            <div className={Styles.time_row}>
              <span>质押时间</span>
              <strong>{order.stakeTimeText}</strong>
            </div>
            <div className={Styles.time_row}>
              <span>可赎回时间</span>
              <strong>{order.availableRedeemTimeText}</strong>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export default StakeHistoryPage;
