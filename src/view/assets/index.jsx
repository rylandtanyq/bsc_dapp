import { useEffect, useState } from "react";
import styles from "./index.module.scss";

import topimgZh from "../../assets/image/top_zh.png";
import topimgEn from "../../assets/image/top_en.png";
import boxContainer from "../../assets/image/box_container.png";
import notice from "../../assets/image/notice.png";
import boximg from "../../assets/image/boximg.png";
import buttonZh from "../../assets/image/button_zh.png";
import buttonEn from "../../assets/image/button_en.png";
import tooltipZh from "../../assets/image/tip_zh.png";
import tooltipEn from "../../assets/image/tip_en.png";
import reviewListimgZh from "../../assets/image/reviewList_zh.png";
import reviewListimgEn from "../../assets/image/reviewList_en.png";
import icon1 from "../../assets/image/icon1.png";
import icon2 from "../../assets/image/icon2.png";
import icon3 from "../../assets/image/icon3.png";
import icon4 from "../../assets/image/icon4.png";
import icon5 from "../../assets/image/icon5.png";
import icon6 from "../../assets/image/icon6.png";
import icon7 from "../../assets/image/icon7.png";
import icon8 from "../../assets/image/icon8.png";
import icon9 from "../../assets/image/icon9.png";
import icon10 from "../../assets/image/icon10.png";
import iconbg from "../../assets/image/iconbg.png";
import recordbg from "../../assets/image/recordbg.png";
import recordtitleZh from "../../assets/image/recordtitle_zh.png";
import recordtitleEn from "../../assets/image/recordtitle_en.png";
import recordItemImg from "../../assets/image/record_item_img.png";
import close from "../../assets/image/close.png";
import modelbg from "../../assets/image/modelbg.png";
import titleZh from "../../assets/image/title_zh.png";
import titleEn from "../../assets/image/title_en.png";
import centerbg from "../../assets/image/centerbg.png";
import buttonbg from "../../assets/image/buttonbg.png";

const animationFrames = Object.entries(
  import.meta.glob("../../assets/image/animation/*.png", {
    eager: true,
    import: "default",
  }),
)
  .sort(([frameA], [frameB]) => frameA.localeCompare(frameB))
  .map(([, frame]) => frame);

const animationFrameInterval = 40;

const iconList = [
  { code: 0, src: icon1, text: "15U TTS", textRemark: "价值15U的TTS", textRemarkEn: "TTS worth 15U" },
  { code: 1, src: icon2, text: "20U TTS", textRemark: "价值20U的TTS", textRemarkEn: "TTS worth 20U" },
  { code: 2, src: icon3, text: "30U TTS", textRemark: "价值30U的TTS", textRemarkEn: "TTS worth 30U" },
  { code: 3, src: icon4, text: "1000GST", textRemark: "1000枚GST", textRemarkEn: "1000 GST" },
  { code: 4, src: icon5, text: "2000GST", textRemark: "2000枚GST", textRemarkEn: "2000 GST" },
  { code: 5, src: icon6, text: "3000GST", textRemark: "3000枚GST", textRemarkEn: "3000 GST" },
  { code: 9, src: icon10, text: "200U TTS", textRemark: "价值200U的TTS卡片", textRemarkEn: "TTS card worth 200U" },
  { code: 6, src: icon7, text: "500U TTS", textRemark: "价值500U的TTS卡片", textRemarkEn: "TTS card worth 500U" },
  { code: 7, src: icon8, text: "1000U TTS", textRemark: "价值1000U的TTS卡片", textRemarkEn: "TTS card worth 1000U" },
  { code: 8, src: icon9, text: "3000U TTS", textRemark: "价值3000U的TTS卡片", textRemarkEn: "TTS card worth 3000U" },
];

const defaultRecordList = [];

export default function BlindBoxPage({
  lang = "zh",
  recordList = defaultRecordList,
  noticeText,
  onMyCards,
}) {
  const isEn = String(lang).startsWith("en");
  const [showAnimationModal, setShowAnimationModal] = useState(false);
  const [showPrizeModal, setShowPrizeModal] = useState(false);
  const [animationFrameIndex, setAnimationFrameIndex] = useState(0);
  const [blindboxResult, setBlindboxResult] = useState(iconList[0]);

  const topImage = isEn ? topimgEn : topimgZh;
  const buttonImage = isEn ? buttonEn : buttonZh;
  const reviewListImage = isEn ? reviewListimgEn : reviewListimgZh;
  const recordTitleImage = isEn ? recordtitleEn : recordtitleZh;
  const tooltipImage = isEn ? tooltipEn : tooltipZh;
  const modalTitleImage = isEn ? titleEn : titleZh;

  const finalNoticeText =
    noticeText ||
    (isEn
      ? "TTS Card Blind Box: 10 UTT per try, 100% chance of winning!"
      : "TTS卡片盲盒 价值10UTT一次 百分百中奖！");

  useEffect(() => {
    if (!showAnimationModal) {
      return undefined;
    }

    let nextFrameIndex = 0;
    const timer = window.setInterval(() => {
      nextFrameIndex += 1;

      if (nextFrameIndex >= animationFrames.length) {
        window.clearInterval(timer);
        setShowAnimationModal(false);
        setShowPrizeModal(true);
        return;
      }

      setAnimationFrameIndex(nextFrameIndex);
    }, animationFrameInterval);

    return () => {
      window.clearInterval(timer);
    };
  }, [showAnimationModal]);

  const handleBoxClick = () => {
    if (showAnimationModal) {
      return;
    }

    const randomIndex = Math.floor(Math.random() * iconList.length);
    const result = iconList[randomIndex];

    setBlindboxResult(result);
    setAnimationFrameIndex(0);
    setShowPrizeModal(false);
    setShowAnimationModal(true);
  };

  const handlePrizeModalClose = () => {
    setShowPrizeModal(false);
  };

  return (
    <div className={styles.activeContainer}>
      <div className={styles.topImg}>
        <img src={topImage} alt="" />
      </div>

      <div className={styles.contentCenter}>
        <div className={styles.contentImg}>
          <img src={boxContainer} alt="" />
        </div>

        <div className={styles.content}>
          <div className={styles.contentTop}>
            <div className={styles.noticeContent}>
              <div className={styles.noticeBar}>
                <img src={notice} alt="" />
                <div>{finalNoticeText}</div>
              </div>
            </div>

            <div className={styles.text} onClick={onMyCards}>
              {isEn ? "My Cards" : "我的卡牌"}
            </div>
          </div>

          <div className={styles.bundbox}>
            {Array.from({ length: 9 }, (_, index) => (
              <img
                src={boximg}
                alt=""
                key={index}
                onClick={handleBoxClick}
              />
            ))}
          </div>

          <div className={styles.button}>
            <img src={buttonImage} alt="" onClick={handleBoxClick} />

            <div className={styles.tooltip}>
              <img src={tooltipImage} alt="" />
            </div>
          </div>

          <div className={styles.reviewList}>
            <div className={styles.bgimg}>
              <img src={reviewListImage} alt="" />
            </div>

            <div className={styles.listContent}>
              <div className={styles.iconlist}>
                {iconList.map((item, index) => (
                  <div className={styles.item} key={index}>
                    <img src={iconbg} alt="" />

                    <div className={styles.icon}>
                      <div>
                        <img src={item.src} alt="" />
                      </div>
                      <div>{item.text}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className={styles.recordList}>
            <div className={styles.bgimg}>
              <img src={recordbg} alt="" />
            </div>

            <div className={styles.listContent}>
              <div className={styles.title}>
                <img src={recordTitleImage} alt="" />
              </div>

              <div className={styles.list}>
                {recordList.map((item, index) => {
                  const currentItem =
                    iconList.find((icon) => icon.code === item.lotteryAwardId) || iconList[0];

                  return (
                    <div className={styles.item} key={index}>
                      <div className={styles.itemBg}>
                        <img src={recordItemImg} alt="" />
                      </div>

                      <div className={styles.itemContent}>
                        <div className={styles.img}>
                          <img src={currentItem.src} alt="" />
                        </div>

                        <div className={styles.rightContent}>
                          <div className={styles.title}>
                            {isEn
                              ? `Won ${currentItem.textRemarkEn}`
                              : `抽奖获得${currentItem.textRemark}`}
                          </div>
                          <div className={styles.time}>{item.createTime}</div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {showAnimationModal && (
        <div className={styles.modalMask}>
          <div className={styles.animationModal}>
            <img src={animationFrames[animationFrameIndex]} alt="" />
          </div>
        </div>
      )}

      {showPrizeModal && (
        <div className={styles.modalMask}>
          <div className={styles.prizeModalWrap}>
            <div className={styles.modalContent}>
              <div className={styles.bgimg}>
                <img src={modelbg} alt="" />
              </div>

              <div className={styles.modalInner}>
                <div className={styles.title}>
                  <img src={modalTitleImage} alt="" />
                </div>

                <div className={styles.center}>
                  <img src={centerbg} alt="" />

                  <div className={styles.iconBox}>
                    <img src={blindboxResult.src} alt="" />
                  </div>
                </div>

                <div className={styles.modalText}>
                  {isEn
                    ? `Congratulations, you won ${blindboxResult.textRemarkEn}`
                    : `恭喜抽奖获得${blindboxResult.textRemark}`}
                </div>

                <div className={styles.tip}>
                  {isEn
                    ? "Please check your blind box draw record later"
                    : "稍后请在盲盒抽取记录里面查看"}
                </div>

                <div className={styles.ok} onClick={handlePrizeModalClose}>
                  <img src={buttonbg} alt="" />
                  <div className={styles.okText}>
                    {isEn ? "Got it" : "知道了"}
                  </div>
                </div>
              </div>
            </div>

            <div className={styles.closeButton} onClick={handlePrizeModalClose}>
              <img src={close} alt="" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
