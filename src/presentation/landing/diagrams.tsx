import { getT } from "../i18n/server";
import { Icon } from "../ui/icon";
import { Status } from "../ui/primitives";

export async function RoomDiagram() {
  const t = await getT();
  return (
    <div className="diagram diagram--room" aria-label={t("diagram.room.aria")}>
      <div className="diagram__tag">{t("diagram.room.tag")}</div>
      <div className="plan">
        <span className="plan__wall plan__wall--top">4.2 m</span>
        <span className="plan__wall plan__wall--side">3.4 m</span>
        <div className="plan__door" />
        <div className="plan__window" />
        <div className="scan-path">
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className="plan__label">
          {t("diagram.room.name")}
          <br />
          <small>14.2 m²</small>
        </div>
      </div>
      <div className="diagram__footer">
        <span>LiDAR</span>
        <span>KIRI .glb</span>
        <span>{t("diagram.room.manual")}</span>
      </div>
    </div>
  );
}

export async function ModelDiagram() {
  const t = await getT();
  return (
    <div className="diagram diagram--model" aria-label={t("diagram.model.aria")}>
      <div className="model-source">
        <div className="sofa-sketch">
          <i />
          <i />
          <i />
        </div>
        <span>IMG_2048.JPG</span>
      </div>
      <div className="model-arrow">
        <Icon name="arrow" size={24} />
        <span>~60 s</span>
      </div>
      <div className="model-result">
        <div className="wire-sofa">
          <i />
          <i />
          <i />
        </div>
        <Status type="fits">{t("diagram.model.scaled")}</Status>
      </div>
      <div className="dimension dimension--w">200 cm</div>
      <div className="dimension dimension--h">82 cm</div>
      <div className="hi3d">
        <Icon name="spark" size={14} /> {t("diagram.model.hi3d")}
      </div>
    </div>
  );
}

export async function FitDiagram() {
  const t = await getT();
  return (
    <div className="diagram diagram--fit" aria-label={t("diagram.fit.aria")}>
      <div className="fit-plan">
        <div className="fit-plan__sofa">{t("diagram.fit.sofa")}</div>
        <div className="fit-plan__table">{t("diagram.fit.table")}</div>
        <div className="fit-plan__door" />
        <div className="fit-plan__walk">{t("diagram.fit.walkway45")}</div>
      </div>
      <div className="check-stack">
        <div>
          <Status type="fits">{t("diagram.fit.fits")}</Status>
          <span>{t("diagram.fit.wall")}</span>
        </div>
        <div>
          <Status type="tight">{t("diagram.fit.tight")}</Status>
          <span>{t("diagram.fit.walkway")}</span>
        </div>
        <div>
          <Status type="fail">{t("diagram.fit.fail")}</Status>
          <span>{t("diagram.fit.door")}</span>
        </div>
      </div>
    </div>
  );
}
