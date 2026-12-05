import { getT } from "../i18n/server";
import { Icon } from "../ui/icon";
import { Status } from "../ui/primitives";

/** Static editor screenshot used in the landing hero (screen D1 from the design). */
export async function RoomEditorPreview() {
  const t = await getT();
  return (
    <div className="editor" id="demo" aria-label={t("preview.aria")}>
      <div className="editor__bar">
        <div className="editor__brand">M</div>
        <span>{t("preview.title")}</span>
        <div className="editor__view">
          <b>3D</b>
          <span>2D</span>
        </div>
        <button type="button" tabIndex={-1}>
          <Icon name="measure" size={15} /> {t("preview.measure")}
        </button>
        <button className="editor__share" type="button" tabIndex={-1}>
          {t("preview.share")}
        </button>
      </div>
      <div className="editor__body">
        <aside className="editor__left">
          <p className="eyebrow">{t("preview.layers")}</p>
          <div className="layer">
            <Icon name="scan" size={15} />
            <span>{t("preview.walls")}</span>
            <small>✓</small>
          </div>
          <div className="layer">
            <Icon name="door" size={15} />
            <span>{t("preview.doors")}</span>
            <small>3</small>
          </div>
          <div className="layer">
            <Icon name="layers" size={15} />
            <span>{t("preview.furniture")}</span>
            <small>4</small>
          </div>
          <div className="item-row item-row--active">
            <div className="item-thumb item-thumb--sofa" />
            <div>
              <b>{t("preview.sofa")}</b>
              <span>200 × 88 × 82 cm</span>
            </div>
          </div>
          <div className="item-row">
            <div className="item-thumb item-thumb--dash">
              <Icon name="spark" size={14} />
            </div>
            <div>
              <b>{t("preview.armchair")}</b>
              <span>{t("preview.generating")}</span>
            </div>
          </div>
        </aside>
        <div className="viewport">
          <div className="room">
            <div className="room__window">
              <i />
              <i />
              <i />
            </div>
            <div className="room__rug" />
            <div className="room__table">
              <i />
            </div>
            <div className="room__sofa">
              <div className="sofa__back">
                <i />
                <i />
                <i />
              </div>
              <div className="sofa__seat">
                <i />
                <i />
                <i />
              </div>
              <span className="measure-line">200 cm</span>
            </div>
            <div className="room__plant" />
            <div className="room__door" />
            <span className="clearance">12 cm</span>
            <span className="axis axis--x">X</span>
            <span className="axis axis--z">Z</span>
          </div>
          <div className="viewport__tool">
            <button type="button" tabIndex={-1}>
              +
            </button>
            <button type="button" tabIndex={-1}>
              −
            </button>
            <button type="button" tabIndex={-1}>
              ⌂
            </button>
          </div>
          <div className="viewport__caption">
            <span>4.2 × 3.4 m</span>
            <span>{t("preview.items")}</span>
          </div>
        </div>
        <aside className="editor__right">
          <div className="fit-heading">
            <div>
              <span className="eyebrow">{t("preview.analysis")}</span>
              <h3>{t("preview.fitCheck")}</h3>
            </div>
            <b>{t("preview.checks")}</b>
          </div>
          <div className="fit-row">
            <Status type="fits">{t("diagram.fit.fits")}</Status>
            <p>{t("preview.row1")}</p>
            <span>{t("preview.row1.note")}</span>
          </div>
          <div className="fit-row">
            <Status type="tight">{t("diagram.fit.tight")}</Status>
            <p>{t("preview.row2")}</p>
            <span>{t("preview.row2.note")}</span>
          </div>
          <div className="fit-row">
            <Status type="fail">{t("diagram.fit.fail")}</Status>
            <p>{t("preview.row3")}</p>
            <span>{t("preview.row3.note")}</span>
          </div>
          <button className="fit-button" type="button" tabIndex={-1}>
            {t("preview.report")} <Icon name="arrow" />
          </button>
        </aside>
      </div>
      <div className="editor__status">
        <span className="saved">
          <Icon name="check" size={13} /> {t("preview.saved")}
        </span>
        <span>{t("preview.area")}</span>
        <span>{t("preview.ceiling")}</span>
      </div>
    </div>
  );
}
