import { Icon } from "../ui/icon";
import { Status } from "../ui/primitives";

/** Static editor screenshot used in the landing hero (screen D1 from the design). */
export function RoomEditorPreview() {
  return (
    <div className="editor" id="demo" aria-label="Muat room editor preview">
      <div className="editor__bar">
        <div className="editor__brand">M</div>
        <span>Living room — Condo, Cheras</span>
        <div className="editor__view">
          <b>3D</b>
          <span>2D</span>
        </div>
        <button type="button" tabIndex={-1}>
          <Icon name="measure" size={15} /> Measure
        </button>
        <button className="editor__share" type="button" tabIndex={-1}>
          Share
        </button>
      </div>
      <div className="editor__body">
        <aside className="editor__left">
          <p className="eyebrow">Room layers</p>
          <div className="layer">
            <Icon name="scan" size={15} />
            <span>Walls</span>
            <small>✓</small>
          </div>
          <div className="layer">
            <Icon name="door" size={15} />
            <span>Doors &amp; windows</span>
            <small>3</small>
          </div>
          <div className="layer">
            <Icon name="layers" size={15} />
            <span>Furniture</span>
            <small>4</small>
          </div>
          <div className="item-row item-row--active">
            <div className="item-thumb item-thumb--sofa" />
            <div>
              <b>3-seater sofa</b>
              <span>200 × 88 × 82 cm</span>
            </div>
          </div>
          <div className="item-row">
            <div className="item-thumb item-thumb--dash">
              <Icon name="spark" size={14} />
            </div>
            <div>
              <b>Rattan armchair</b>
              <span>Generating 3D model…</span>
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
            <span>4 items</span>
          </div>
        </div>
        <aside className="editor__right">
          <div className="fit-heading">
            <div>
              <span className="eyebrow">Room analysis</span>
              <h3>Fit check</h3>
            </div>
            <b>3 checks</b>
          </div>
          <div className="fit-row">
            <Status type="fits">Fits</Status>
            <p>Sofa fits the wall</p>
            <span>12 cm to spare</span>
          </div>
          <div className="fit-row">
            <Status type="tight">Tight</Status>
            <p>Walkway is 45 cm</p>
            <span>60 cm recommended</span>
          </div>
          <div className="fit-row">
            <Status type="fail">Doesn&apos;t fit</Status>
            <p>Wardrobe blocks door swing</p>
            <span>Move it at least 32 cm</span>
          </div>
          <button className="fit-button" type="button" tabIndex={-1}>
            View full report <Icon name="arrow" />
          </button>
        </aside>
      </div>
      <div className="editor__status">
        <span className="saved">
          <Icon name="check" size={13} /> All changes saved
        </span>
        <span>Area 14.2 m²</span>
        <span>Ceiling 2.7 m</span>
      </div>
    </div>
  );
}
