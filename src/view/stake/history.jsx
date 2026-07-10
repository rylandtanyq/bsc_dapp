import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useWallet } from '../../hooks/useWallet.js';
import {
  getStakeErrorMessage,
  readStakeOrderPage,
} from '../../utils/stakehub.js';
import Styles from './history.module.scss';

const DEFAULT_PAGE_SIZE = 10;

function StakeHistoryPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [requestPageNo, setRequestPageNo] = useState(1);
  const [requestPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [totalAmount, setTotalAmount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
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
      setTotalAmount(0);
      setTotalPages(1);
      return;
    }

    if (!isBsc) {
      setOrders([]);
      setError('请切换到 BSC 后查看记录');
      setTotalAmount(0);
      setTotalPages(1);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const pageData = await readStakeOrderPage(account, {
        requestPageNo,
        requestPageSize,
        stakeStatus: 1,
      });
      setOrders(pageData.list);
      setTotalAmount(pageData.total);
      setTotalPages(pageData.totalPages);

      if (requestPageNo > pageData.totalPages) {
        setRequestPageNo(pageData.totalPages);
      }
    } catch (historyError) {
      setOrders([]);
      setTotalAmount(0);
      setTotalPages(1);
      setError(getStakeErrorMessage(historyError));
    } finally {
      setLoading(false);
    }
  }, [account, isBsc, requestPageNo, requestPageSize]);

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

  const displayedTotalPages = Math.max(1, totalPages);

  const handlePrevPage = () => {
    setRequestPageNo((currentPageNo) => Math.max(1, currentPageNo - 1));
  };

  const handleNextPage = () => {
    setRequestPageNo((currentPageNo) => Math.min(displayedTotalPages, currentPageNo + 1));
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
          <strong>{totalAmount}</strong>
        </div>
        <div className={Styles.summary_item}>
          <span>记录范围</span>
          <strong>当前钱包</strong>
        </div>
      </div>

      {account && isBsc && (
        <div className={Styles.list_toolbar}>
          <div className={Styles.page_text}>{`第 ${requestPageNo}/${displayedTotalPages} 页 · 共 ${totalAmount} 条`}</div>
        </div>
      )}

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
          <p>正在读取质押记录...</p>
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
                  order.stakeStatus === 1 ? Styles.done : ''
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

      {account && isBsc && (
        <div className={Styles.list_pager}>
          <button
            type="button"
            className={Styles.pager_button}
            onClick={handlePrevPage}
            disabled={loading || requestPageNo <= 1}
          >
            上一页
          </button>
          <button
            type="button"
            className={Styles.pager_button}
            onClick={handleNextPage}
            disabled={loading || requestPageNo >= displayedTotalPages}
          >
            下一页
          </button>
        </div>
      )}
    </div>
  );
}

export default StakeHistoryPage;
