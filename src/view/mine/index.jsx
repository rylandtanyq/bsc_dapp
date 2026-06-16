import Styles from './index.module.scss';
import RewardsImg from '../../assets/image/rewards.png';
import RewardsGiftImg from '../../assets/image/rewards_gift.png';
import { InformationCircleFill } from 'antd-mobile-icons';

function Index() {

  function formatAddress(value, start = 4, end = 4) {
    if (!value) return ''
    if (value.length <= start + end) return value
    return `${value.slice(0, start)}...${value.slice(-end)}`
  }

  return (
    <div className={Styles.page}>
      <div className={Styles.user_wrap}>
        <div className={Styles.avatar}></div>
        <div className={Styles.user_info}>
          <p className={Styles.my_invate_code}>我的邀请码</p>
          <div className={Styles.invite_code}>
            <span className={Styles.code}>TTTT99999</span>
            <div className={Styles.copy}>
              <i className="iconfont icon-fuzhi"></i>
              <span className={Styles.copy_text}>复制</span>
            </div>
          </div>
        </div>
      </div>
      <div className={Styles.invited_rewards}>
        <div className={Styles.invited_left}>
          <p className={Styles.title}>邀请奖励</p>
          <p className={Styles.link}>https://ttdapp.com/?code=TT
            888888</p>
          <div className={Styles.copy_button}>
            <i className="iconfont icon-fuzhi"></i>
            <span className={Styles.copy_button_text}>复制</span>
          </div>
        </div>
        <div className={Styles.invited_right}>
          <img src={RewardsImg} className={Styles.rewards_img} alt="" />
        </div>
      </div>
      <div className={Styles.rewards_rules_title}>邀请奖励规则</div>
      <div className={Styles.rewards_rules}>
        <div className={Styles.rules_left}>
          <p className={Styles.level1rewards}>一级推荐奖励</p>
          <p className={Styles.threepercent}>3%</p>
          <p className={Styles.rule_desc}><InformationCircleFill />&nbsp;好友质押收益的3%作为奖励</p>
        </div>
        <div className={Styles.rules_right}>
          <img src={RewardsGiftImg} className={Styles.rewards_gift} alt="" />
        </div>
      </div>
      <div className={Styles.rewards_rules_title}>邀请数据</div>
      <div className={Styles.invide_data}>
        <div className={Styles.invide_data_child}>
          <div className={Styles.text}>邀请人数</div>
          <div className={Styles.data}><span className={Styles.num}>128</span>人</div>
        </div>
        <div className={Styles.invide_data_child}>
          <div className={Styles.text}>有效质押人数</div>
          <div className={Styles.data}><span className={Styles.num}>96</span>人</div>
        </div>
        <div className={Styles.invide_data_child}>
          <div className={Styles.text}>累计获得奖励</div>
          <div className={`${Styles.data} ${Styles.data_green}`}><span className={Styles.num}>1250.00</span>TT</div>
        </div>
        <div className={Styles.invide_data_child}>
          <div className={Styles.text}>昨日获得奖励</div>
          <div className={`${Styles.data} ${Styles.data_green}`}><span className={Styles.num}>35.5</span>TT</div>
        </div>
      </div>
      <div className={Styles.rewards_rules_title}>我的邀请列表</div>
      <div className={Styles.invide_list}>
        <div className={Styles.list_title}>
          <div className={Styles.address}>地址</div>
          <div className={Styles.recharge_amount}>充值金额</div>
          <div className={Styles.refund_amount}>返还金额</div>
        </div>
        {
          Array.from({ length: 15 }).map(() => {
            return <div className={Styles.list_tile}>
              <div className={Styles.address}>{formatAddress('0xajksa78s6d7a6s7d')}</div>
              <div className={Styles.recharge_amount}>1000</div>
              <div className={Styles.refund_amount}>35.09</div>
            </div>;
          })
        }
      </div>
    </div>
  )
}

export default Index;
