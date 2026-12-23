import type { StoreConfig, StoreId } from '../game/v2';
import { STORE_VISUALS } from './theme';

const INK = '#17353B';
const INK3 = {
  stroke: INK,
  strokeWidth: 3.2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function WindowGoods({ storeId }: { storeId: StoreId }) {
  if (storeId === 'fruit') {
    return (
      <g {...INK3}>
        {/* 藤筐里的苹果、橙子和一串垂到筐边的葡萄 */}
        {[148, 180, 214, 250, 279].map((x, i) => (
          <g key={x} transform={`translate(${x} ${i % 2 ? 302 : 311})`}>
            <circle r="18" fill={i % 2 ? '#FFAA30' : '#EB5352'} />
            <path d="M-9 -6q1-5 6-5" fill="none" stroke="#FFF9E3" strokeWidth="4" />
            <path d="M0-17q4-17 17-12-1 10-17 12l-5-8" fill="#8FBD54" />
          </g>
        ))}
        <path d="M132 316h166l-10 33H140z" fill="#DA9658"/>
        <path d="M134 327h160m-156 11h154m-133-17 3 22m26-22 2 22m28-22v22m31-22-3 22m29-22-3 22" fill="none" stroke="#8F562F"/>
        <path d="M310 296q-24-4-20-20 22-4 20 20l15-18" fill="#63A860"/>
        {[[310,337],[300,324],[322,324],[293,309],[310,310],[330,309],[304,296],[322,296]].map(([cx,cy],i) => (
          <g key={i}>
            <circle cx={cx} cy={cy} r="10" fill={i % 2 ? '#B18BCD' : '#9263AB'}/>
            <circle cx={cx-3} cy={cy-4} r="2.5" fill="#FFE6F6" stroke="none"/>
          </g>
        ))}
      </g>
    );
  }
  if (storeId === 'books') {
    return (
      <g {...INK3}>
        {/* 斜靠的书脊、压着书签的摊开读本 */}
        {[164,189,214,239].map((x, i) => (
          <g key={x} transform={`translate(${x} 350) rotate(${i === 0 ? -15 : 0})`}>
            <rect x="-12" y={-65 - i % 2 * 14} rx="3" width="24" height={65 + i % 2 * 14} fill={['#E35341','#F7C84B','#339674','#76579C'][i]} />
            <path d="M-11-53h22M-11-12h22"/>
            <path d="M0-42v19" stroke="#FFF9E3" strokeWidth="5"/>
          </g>
        ))}
        <path d="M246 307q25-11 49 3 23-14 49-3v41h-98z" fill="#E8522F"/>
        <path d="M249 300q24-11 46 4 22-15 46-4v42q-25-7-46 6-24-13-46-6z" fill="#FFFBDA"/>
        <path d="M295 305v40m-38-36q12-4 28 2m-28 8q12-4 28 2m-28 8q12-4 22 0m25-18q11-6 29-3m-29 13q11-6 29-3" fill="none"/>
        <path d="M314 296v35l6-7 6 5v-34z" fill="#E8522F"/>
      </g>
    );
  }

  if (storeId === 'drinks') {
    return (
      <g>
        {/* 矿泉水 */}
        <rect x="147" y="277" width="18" height="14" rx="4" fill="#2856C7" {...INK3} />
        <rect x="140" y="289" width="32" height="61" rx="9" fill="#EEF7FF" {...INK3} />
        <rect x="144" y="309" width="24" height="23" rx="3" fill="#2856C7" {...INK3} />
        <path d="M148 321c3-3 6-3 9 0s6 3 9 0" fill="none" stroke="#FFF9E3" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M148 295v4" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity=".75" />

        {/* 柠檬茶 */}
        <rect x="216" y="276" width="18" height="14" rx="4" fill={INK} {...INK3} />
        <rect x="209" y="288" width="32" height="62" rx="9" fill="#F7C84B" {...INK3} />
        <rect x="212" y="307" width="26" height="26" rx="3" fill="#FFF9E3" {...INK3} />
        <circle cx="225" cy="320" r="8" fill="#F3B93F" {...INK3} />
        <path d="M225 312v16M217 320h16M225 320l5-5" fill="none" stroke={INK} strokeWidth="1.9" strokeLinecap="round" />
        <path d="M217 295v4" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity=".7" />

        {/* 盒装牛奶 */}
        <path d="m298 287 8-12 8 4-7 11" fill="none" stroke="#E8522F" strokeWidth="4.2" strokeLinecap="round" />
        <path d="M280 349V303l15-18 19 11v53z" fill="#FFF5DD" {...INK3} />
        <path d="m280 303 15-18 19 11z" fill="#F3B93F" {...INK3} />
        <path d="M295 285v18" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
        <rect x="287" y="316" width="19" height="20" rx="2.5" fill="#2856C7" />
        <path d="M299 320c2 3 4.5 5 4.5 7.2a4.5 4.5 0 0 1-9 0c0-2.2 2.5-4.2 4.5-7.2z" fill="#FFF9E3" />
        <path d="M311 325h-5M311 328h-5" stroke="#E8522F" strokeWidth="2" strokeLinecap="round" />
      </g>
    );
  }

  if (storeId === 'stationery') {
    return (
      <g>
        {/* 笔记本 */}
        <g transform="rotate(-4 161 323)">
          <rect x="132" y="294" width="58" height="55" rx="6" fill="#E8522F" {...INK3} />
          <rect x="132" y="294" width="11" height="55" rx="5" fill="#B53822" {...INK3} />
          <rect x="152" y="312" width="29" height="21" rx="2" fill="#FFF9E3" />
          <path d="M157 319h18M157 324h12" fill="none" stroke="#B53822" strokeWidth="2.2" strokeLinecap="round" />
          {[302, 313, 324, 335, 344].map((y) => (
            <circle key={y} cx="138" cy={y} r="3" fill="#FFF9E3" stroke={INK} strokeWidth="2.2" />
          ))}
          <path d="M178 294v13l4-3 4 3v-13z" fill="#F3B93F" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
        </g>

        {/* 笔筒与三支笔 */}
        <path d="M222 287v36M231 283v40M241 290v33" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" />
        <path d="M222 289v30" fill="none" stroke="#F3B93F" strokeWidth="5" strokeLinecap="round" />
        <path d="M231 286v32" fill="none" stroke="#E8522F" strokeWidth="5" strokeLinecap="round" />
        <path d="M241 292v25" fill="none" stroke="#2E8B6C" strokeWidth="5" strokeLinecap="round" />
        <path d="M211 322h39l-4 29h-31z" fill="#2856C7" {...INK3} />
        <path d="M217 331c4-3 7-3 11 0s7 3 11 0" fill="none" stroke="#FFF9E3" strokeWidth="2.3" strokeLinecap="round" />
        <path d="M217 339h24" fill="none" stroke="#FFF9E3" strokeWidth="2.3" strokeLinecap="round" opacity=".75" />

        {/* 文件夹 */}
        <g transform="rotate(3 300 322)">
          <rect x="280" y="300" width="39" height="45" rx="3" fill="#FFF9E3" {...INK3} />
          <path d="M272 314q0-4 4-4h16l6 7h23q4 0 4 4v25q0 4-4 4h-45q-4 0-4-4z" fill="#2856C7" {...INK3} />
          <path d="M281 324h29M281 330h18" fill="none" stroke="#FFF9E3" strokeWidth="2.4" strokeLinecap="round" />
          <path d="m288 303 8 6" fill="none" stroke="#E8522F" strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
    );
  }

  return (
    <g>
      {/* 面包 */}
      <path d="M130 332c0-12 8-21 20-21h22c12 0 20 9 20 21v15q0 4-4 4h-54q-4 0-4-4z" fill="#F3B93F" {...INK3} />
      <path d="M147 323c4-3 7-3 11 0M162 318c4-2 7-2 10 0M179 322c3-2 5-2 8-1" fill="none" stroke="#B53822" strokeWidth="3" strokeLinecap="round" />
      <path d="M131 338c13 5 27 5 40 0" fill="none" stroke={INK} strokeWidth="2.3" strokeLinecap="round" opacity=".45" />

      {/* 瓶装牛奶 */}
      <rect x="221" y="292" width="14" height="25" rx="3" fill="#FFF9E3" {...INK3} />
      <path d="M213 319c0-5 5-8 15-8s15 3 15 8v30h-30z" fill="#FFF9E3" {...INK3} />
      <rect x="218" y="282" width="20" height="12" rx="4" fill="#2E8B6C" {...INK3} />
      <rect x="215" y="323" width="26" height="19" rx="3" fill="#1C6B53" {...INK3} />
      <path d="M228 326c2.3 3 5 5.4 5 8a5 5 0 0 1-10 0c0-2.6 2.7-5 5-8z" fill="#FFF9E3" />
      <path d="M219 307c3-2 5-2 7-2" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" opacity=".45" />

      {/* 薯片 */}
      <path d="M286 300q5-5 9 0 4-5 9 0 4-5 9 0v49h-27z" fill="#2E8B6C" {...INK3} />
      <ellipse cx="300" cy="322" rx="13" ry="10" fill="#F3B93F" {...INK3} />
      <path d="M293 323c2-4 6-5 10-1M295 309v4M306 309v4" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M288 339q12 4 24 0" fill="none" stroke="#FFF9E3" strokeWidth="2.2" strokeLinecap="round" opacity=".8" />
      <circle cx="317" cy="337" r="4" fill="#F3B93F" {...INK3} />
      <circle cx="291" cy="343" r="3.2" fill="#F3B93F" {...INK3} />
    </g>
  );
}

export function Shopfront({ store }: { store: StoreConfig }) {
  const visual = STORE_VISUALS[store.id];
  const stripeWidth = 32;
  const stripeStart = 96;
  const stripes = Array.from({ length: 14 }, (_, index) => {
    const x = stripeStart + index * stripeWidth;
    return {
      x,
      index,
      d: `M${x} 153h${stripeWidth}v54q0 16-16 16t-16-16z`,
    };
  });

  return (
    <svg
      className="shopfront-art"
      viewBox="-133 -10 906 517"
      role="img"
      aria-labelledby="shopfront-title shopfront-desc"
    >
      <title id="shopfront-title">{`${store.name}门面插画`}</title>
      <desc id="shopfront-desc">
        {`一间挂着铃铛和遮阳篷的校园小店，招牌写着“${store.shortName}”，橱窗里摆着${store.products
          .map((product) => product.name)
          .join('、')}。`}
      </desc>
      <defs>
        <pattern id="sf-halftone" width="8" height="8" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.35" fill={INK} opacity=".22" />
        </pattern>
        <clipPath id="sf-window-clip">
          <rect x="125" y="258" width="228" height="112" rx="9" />
        </clipPath>
        <clipPath id="sf-door-clip">
          <path d="M418 346V298q0-24 32-24t32 24v48z" />
        </clipPath>
      </defs>

      {/* 远处的钟楼、教学楼和校道 */}
      <g stroke={INK} strokeLinejoin="round" strokeLinecap="round" strokeWidth="3">
        <g fill="#fffdf4" stroke="#829c95" strokeWidth="2.5">
          <path d="M-98 108q-5-19 20-20 8-36 45-18 21-7 25 15 25-1 26 23z"/>
          <path d="M608 151q-2-20 20-20 5-31 38-22 11-19 37-6 10 6 11 21 25-3 25 27z"/>
        </g>
        <g stroke="#54716a" fill="#f7deb0">
          <path d="M-102 397V246H110V397M535 386V213H704V386"/>
          <path d="M-109 246v-12H94v12zM531 213v-12H711v12z" fill="#dc8364"/>
          {[-78,-39,0,39,575,613,651].map(x =>
            <path key={x} d="M0 0h18v31H0zM0 49h18v31H0z" transform={`translate(${x} ${x > 100 ? 230 : 264})`} fill="#b5d6d0" strokeWidth={2} />
          )}
          <path d="M-58 318V181H28V318" fill="#fff0c7" />
          <path d="M-15 137V94l41 10-41 11" fill="#ef7553" />
          <path d="M-70 182l55-56 55 56z" fill="#de7652" />
          <circle cx="-15" cy="223" r="26" fill="#fffdf4"/>
          <path d="M-15 205v18l13 6" fill="none"/>
        </g>
        <path d="M-119 424Q-80 379 68 379H562Q721 370 759 428L611 454H38Z" fill="#bdce81"/>
        <path d="M-111 432H742M-60 449h65m622 5h55M80 478h74m58 8h152m138-6h65" fill="none" />
        {[-79,34,608,700].map((x,i) => (
          <g key={x} transform={`translate(${x} 405) scale(${[.76,.94,.89,1.12][i]})`}>
            <ellipse cy="3" rx="29" ry="5" fill="#8aaa64" stroke="none"/>
            <path d="M-5-54h10V0H-5z" fill="#cd9564"/>
            <path d="M0-33C-49-31-66-69-44-101C-56-139-32-182 0-182S52-152 46-111C78-67 49-30 0-33Z" fill={i % 2 ? '#77ad73' : '#aac865'} />
            <path d="M-32-70q16 35 61 11M-26-98l26 24 22-37M0-126v93" fill="none"/>
            <path d="M-25-133q-1-16 14-23" stroke="#eef1b9" strokeWidth="9" fill="none" />
          </g>
        ))}
        <path d="M-126 423q4-34 32-27 12-50 58-23 19-29 60-9 25-7 43 59zM571 424q3-49 32-40 14-35 54-14 36-13 45 19 38-9 50 35z" fill="#71ac78"/>
        <path d="M-102 412l6-7m18 2 8-12m34-8 7 6m626 12 6-5m15 3 5-11m46 7 7 5" stroke="#fff4ba" strokeWidth="5"/>
        <path d="M72 31q10-4 17 7 5-14 19-13m4 34q9-3 14 6 5-13 14-10m513-11q9-5 16 6 4-13 17-10" fill="none" />
      </g>
      <g className="shopfront-backdrop">
        <circle cx="528" cy="91" r="79" fill="#F3B93F" />
        <circle cx="528" cy="91" r="79" fill="url(#sf-halftone)" opacity=".5" />
        <path d="M39 446c31-23 67-27 111-11 38 14 82 12 122-4 63-24 137-11 170-3 40 10 87 9 160-8 13-3 25 4 29 21H39z" fill="#DCE2BE" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
        <path d="m41 61 6 14 15 2-11 10 3 15-13-8-14 8 3-15-11-10 15-2z" fill={visual.second} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
      </g>

      {/* 带错位硬边影子的店面主体 */}
      <g className="shopfront-building">
        <ellipse cx="331" cy="449" rx="256" ry="18" fill={INK} opacity=".17" />
        <rect x="86" y="121" width="498" height="328" rx="22" fill="#BFC7A5" />
        <rect x="72" y="108" width="498" height="332" rx="22" fill={visual.facade} stroke={INK} strokeWidth="6" />
        <path d="M85 421c41-13 95-16 152-5s102 7 160-4 116-7 163 4v18H85z" fill="url(#sf-halftone)" opacity=".45" />

        {/* 橱窗 */}
        <rect x="110" y="246" width="258" height="143" rx="15" fill="#FAF3DD" stroke={INK} strokeWidth="6" />
        <rect x="125" y="258" width="228" height="112" rx="9" fill={visual.windowBg} stroke={INK} strokeWidth="3.6" />
        <g clipPath="url(#sf-window-clip)">
          <path d="M112 258h43l-63 112h-40z" fill="#FFFFFF" opacity=".34" />
          <path d="M185 258h18l-58 112h-26z" fill="#FFFFFF" opacity=".22" />
          {(['drinks', 'stationery', 'convenience', 'fruit', 'books'] as const).map(id => (
            <g key={id} className="window-goods" data-visible={id === store.id}>
              <WindowGoods storeId={id} />
            </g>
          ))}
          <path d="M126 350h227" fill="none" stroke={INK} strokeWidth="4" opacity=".8" />
          <path d="M126 356h227" fill="none" stroke="#FFF9E3" strokeWidth="2.5" opacity=".8" />
        </g>
        <rect x="101" y="386" width="276" height="14" rx="6" fill={visual.accentStrong} stroke={INK} strokeWidth="4.5" />
        <path d="M120 408h68M205 412h102M291 408h48" fill="none" stroke={INK} strokeWidth="2.3" strokeLinecap="round" opacity=".24" />

        {/* 门口与地垫 */}
        <path d="M400 436V292q0-42 51-42t51 42v144z" fill="#FAF3DD" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
        <path d="M418 346V298q0-24 32-24t32 24v48z" fill="#C6DEE4" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
        <g clipPath="url(#sf-door-clip)" opacity=".62">
          <path d="m426 353 44-72 12 3-43 69z" fill="#FFFFFF" />
          <path d="m459 353 21-49 8 2-19 47z" fill="#FFFFFF" />
        </g>
        <rect x="417" y="359" width="68" height="62" rx="6" fill={visual.accent} stroke={INK} strokeWidth="4" />
        <rect x="428" y="371" width="46" height="35" rx="3" fill="none" stroke="#FFF9E3" strokeWidth="2.4" strokeDasharray="4 5" opacity=".8" />
        <circle cx="477" cy="370" r="6.5" fill="#F3B93F" stroke={INK} strokeWidth="3" />
        <g transform="rotate(4 468 382)">
          <rect x="443" y="378" width="49" height="25" rx="3" fill="#FFF9E3" stroke={INK} strokeWidth="2.6" />
          <text x="467.5" y="395" textAnchor="middle" fontFamily="Microsoft YaHei UI, sans-serif" fontSize="12.5" fontWeight="700" fill={INK}>
            营业中
          </text>
        </g>
        <path d="M411 449h108l9 15H402z" fill={visual.accentSoftDeep} stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
        <path d="M428 457h68" fill="none" stroke={INK} strokeWidth="2.4" strokeDasharray="2 5" strokeLinecap="round" opacity=".55" />

        {/* 门边盆栽 */}
        <g>
          <path d="M108 402c-15-12-14-27 9-29 2 15-1 23-9 29zM117 397c-3-18 7-29 23-29-1 17-8 26-23 29zM106 397c-15-4-17-12-15-22 12 2 17 10 15 22z" fill={visual.accent} stroke={INK} strokeWidth="3" strokeLinejoin="round" />
          <path d="M93 404h38l-5 29H98z" fill="#F3B93F" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M96 412h32" fill="none" stroke={INK} strokeWidth="2.4" opacity=".5" />
        </g>
      </g>

      {/* 条纹遮阳篷 */}
      <g className="shopfront-awning">
        <g transform="translate(4 6)" fill={INK} opacity=".22">
          {stripes.map((stripe) => (
            <path key={`shadow-${stripe.index}`} d={stripe.d} />
          ))}
        </g>
        {stripes.map((stripe) => (
          <path
            key={stripe.index}
            d={stripe.d}
            fill={stripe.index % 2 === 0 ? visual.accent : '#FFF8E1'}
            stroke={INK}
            strokeWidth="3.8"
            strokeLinejoin="round"
          />
        ))}
      </g>

      {store.id === 'fruit' && (
        <g {...INK3}>
          <path d="M89 152q-18-35 7-59 20-18 42-2 28-2 26 30l-10 31Z" fill="#E9494B"/>
          <path d="M137 92q-4-14-16-24m14 16q5-29 29-22-4 26-29 22" fill="#82B957"/>
          <path d="M100 119q-2-12 10-15" stroke="#FFF9E3" strokeWidth="7" fill="none"/>
          <path d="M504 415q10-46 71-34l-8 58h-50z" fill="#9B5F3A"/>
          {[517,536,557].map((x, i) => <circle key={x} cx={x} cy={i === 1 ? 368 : 381} r="15" fill={i === 1 ? '#E9494B' : '#FFAF35'}/>)}
          <path d="M498 386h81v18h-81zM500 412h77v18h-77z" fill="#FFC16C"/>
          <path d="M510 391h.1m52 0h.1m-52 27h.1m52 0h.1"/>
        </g>
      )}
      {store.id === 'books' && (
        <g {...INK3}>
          <path d="M78 102q20-16 45-3 25-13 45 3v48H78z" fill="#E8522F"/>
          <path d="M80 91q22-13 43 1 23-14 44-1v49q-19-9-44 5-21-14-43-5Z" fill="#FFF9E3"/>
          <path d="M123 92v52m-35-43 23 3m-23 9 23 3m-23 9 23 3m22-24 25-5m-25 16 25-5m-25 16 25-5" fill="none"/>
          <path d="M142 84v27l6-5 6 4V84z" fill="#F3B93F"/>
          <path d="M504 417h78v21h-78q-13-11 0-21" fill="#F3B93F"/>
          <path d="M514 395h62q12 10 0 21h-62z" fill="#CF5264"/>
          <path d="M507 374h59v21h-59q-12-10 0-21" fill="#76579C"/>
          <path d="M509 384h57m-51 21h59m-62 22h69" stroke="#FFF9E3" strokeWidth="9"/>
        </g>
      )}

      {/* 店招：招牌文字随选店变化 */}
      <g className="shopfront-sign">
        <rect x="168" y="52" width="328" height="86" rx="16" fill={INK} />
        <rect x="160" y="44" width="328" height="86" rx="16" fill={visual.accentStrong} stroke={INK} strokeWidth="5.5" />
        <rect x="171" y="55" width="306" height="64" rx="10" fill="none" stroke={visual.onAccent} strokeWidth="2" strokeDasharray="2 6" opacity=".65" />
        <text x="324" y="68" textAnchor="middle" fontFamily="Microsoft YaHei UI, Microsoft YaHei, sans-serif" fontSize="13.5" fontWeight="700" letterSpacing="4" fill={visual.onAccent} opacity=".9">
          叮 铃 小 店
        </text>
        <text x="324" y="108" textAnchor="middle" fontFamily="ZCOOL KuaiLe, Microsoft YaHei UI, sans-serif" fontSize="41" fill={visual.onAccent}>
          {store.shortName}
        </text>
        <g transform="translate(179 77)" fill="none" stroke={visual.second} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M0 12h20c-3-3-4-6-4-10A6 6 0 0 0 4 2c0 4-1 7-4 10zM7 17h6" />
        </g>
        <circle cx="464" cy="88" r="5" fill={visual.second} stroke={INK} strokeWidth="2.3" />
      </g>

      {/* 门头铃铛：首页一次性轻摆，减少动态时静止 */}
      <g className="shop-bell-group">
        <path d="M456 213v11" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
        <circle cx="456" cy="218" r="4.2" fill={INK} />
        <path d="M437 247c5-1 8-5 8-13 0-8 4-13 11-13s11 5 11 13c0 8 3 12 8 13h-38z" fill="#F3B93F" stroke={INK} strokeWidth="4.5" strokeLinejoin="round" />
        <path d="M444 238c1-7 4-11 8-12" fill="none" stroke="#FFF9E3" strokeWidth="3" strokeLinecap="round" />
        <circle cx="456" cy="254" r="5" fill={INK} />
        <path d="M456 225v-2" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        <path d="M427 217c-2 4-2 8 0 12M485 217c2 4 2 8 0 12" fill="none" stroke={INK} strokeWidth="2.7" strokeLinecap="round" opacity=".55" />
      </g>
    </svg>
  );
}
