import { Icon } from "../ui/icon";
import { Status } from "../ui/primitives";

export function RoomDiagram() {
  return (
    <div className="diagram diagram--room" aria-label="Technical room scanning diagram">
      <div className="diagram__tag">Room scan · 94% complete</div>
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
          Living room
          <br />
          <small>14.2 m²</small>
        </div>
      </div>
      <div className="diagram__footer">
        <span>LiDAR</span>
        <span>KIRI .glb</span>
        <span>Manual</span>
      </div>
    </div>
  );
}

export function ModelDiagram() {
  return (
    <div className="diagram diagram--model" aria-label="AI furniture modelling diagram">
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
        <Status type="fits">Scaled</Status>
      </div>
      <div className="dimension dimension--w">200 cm</div>
      <div className="dimension dimension--h">82 cm</div>
      <div className="hi3d">
        <Icon name="spark" size={14} /> Hi3D generation
      </div>
    </div>
  );
}

export function FitDiagram() {
  return (
    <div className="diagram diagram--fit" aria-label="Fit check diagram">
      <div className="fit-plan">
        <div className="fit-plan__sofa">Sofa</div>
        <div className="fit-plan__table">Table</div>
        <div className="fit-plan__door" />
        <div className="fit-plan__walk">45 cm walkway</div>
      </div>
      <div className="check-stack">
        <div>
          <Status type="fits">Fits</Status>
          <span>Wall clearance</span>
        </div>
        <div>
          <Status type="tight">Tight</Status>
          <span>Walkway</span>
        </div>
        <div>
          <Status type="fail">Doesn&apos;t fit</Status>
          <span>Door swing</span>
        </div>
      </div>
    </div>
  );
}
