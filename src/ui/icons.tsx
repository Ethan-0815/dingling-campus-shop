import type { SVGProps } from 'react';
import type { EventId, EventKind, ProductId, StoreId } from '../game/v2';
import { EVENT_KIND_VISUALS, STORE_VISUALS } from './theme';

type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number };

function iconProps(size: number) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    focusable: false,
  };
}

export function BellIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <path d="M4.5 16.5h15c-1.8-1.7-2.5-4.2-2.5-7A5 5 0 0 0 12 4.2a5 5 0 0 0-5 5.3c0 2.8-.7 5.3-2.5 7Z" />
      <path d="M9.5 19.4a2.7 2.7 0 0 0 5 0M12 2.5v1.7" />
      <path d="M2.6 7.2c.8-1.4 1.8-2.5 3.1-3.3M21.4 7.2A8.7 8.7 0 0 0 18.3 4" opacity=".6" />
    </svg>
  );
}

export function ArrowRightIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <path d="M4 12h15M13.5 6.5 19 12l-5.5 5.5" />
    </svg>
  );
}

export function ArrowLeftIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <path d="M20 12H5M10.5 6.5 5 12l5.5 5.5" />
    </svg>
  );
}

export function HelpIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.2 9.1a2.9 2.9 0 1 1 4.8 2.2c-1.2.7-2 1.3-2 2.8" />
      <path d="M12 17.5h.01" strokeWidth="2.8" />
    </svg>
  );
}

export function BookIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <path d="M3.5 5.5c2.8-.6 5.6-.2 8.5 1.4v12.4c-2.9-1.6-5.7-2-8.5-1.4z" />
      <path d="M20.5 5.5c-2.8-.6-5.6-.2-8.5 1.4v12.4c2.9-1.6 5.7-2 8.5-1.4z" />
      <path d="M6.5 9.3c1.2-.1 2.4.1 3.5.5M14 9.8c1.1-.4 2.3-.6 3.5-.5" opacity=".7" />
    </svg>
  );
}

export function RestartIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <path d="M4.5 10.2A8 8 0 1 1 5 15.8" />
      <path d="M4 4.7v5.8h5.7" />
    </svg>
  );
}

export function HomeIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <path d="m3 11 9-7.5 9 7.5" />
      <path d="M5.4 9.4v10.2h13.2V9.4M9.5 19.6v-6h5v6" />
    </svg>
  );
}

export function CloseIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  );
}

export function CheckIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <path d="m4.5 12.5 5 5L19.5 6.8" />
    </svg>
  );
}

export function PlusIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function MinusIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <path d="M5 12h14" />
    </svg>
  );
}

export function WarningIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <path d="M12 3.6 21.3 19.6H2.7z" />
      <path d="M12 9.2v4.7M12 16.8h.01" strokeWidth="2.5" />
    </svg>
  );
}

export function ReceiptIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <path d="M5.5 3.5h13v17l-2.2-1.6-2.1 1.6-2.2-1.6-2.2 1.6-2.1-1.6-2.2 1.6z" />
      <path d="M8.5 8h7M8.5 11.5h7M8.5 15h4" />
    </svg>
  );
}

export function LockIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
      <path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7M12 14.5v2.5" />
    </svg>
  );
}

export function InfoIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 10.8v5.4M12 7.4h.01" strokeWidth="2.6" />
    </svg>
  );
}

export function BasketIcon({ size = 24, ...rest }: IconProps) {
  return (
    <svg {...iconProps(size)} {...rest}>
      <path d="M4 9.5h16l-1.8 10H5.8z" />
      <path d="m8 9.5 4-6 4 6M9.5 13v3M14.5 13v3" />
    </svg>
  );
}

const INK = {
  stroke: '#17353B',
  strokeWidth: 4,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const THIN_INK = { ...INK, strokeWidth: 2.7 };

export function StoreMark({
  storeId,
  size = 52,
  className,
}: {
  storeId: StoreId;
  size?: number;
  className?: string;
}) {
  const visual = STORE_VISUALS[storeId];
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="32" cy="32" r="29" fill={visual.accentStrong} stroke="#17353B" strokeWidth="3" />
      {storeId === 'fruit' && (
        <g {...THIN_INK}>
          <path d="M32 26Q29 16 20 16M32 23Q32 8 47 13Q45 27 32 23Z" fill="#A9CE64" />
          <path d="M32 26C10 12 9 42 22 50Q28 54 32 51C46 58 55 33 47 26Q42 21 32 26Z" fill="#FFF9E3" />
          <path d="M21 36Q22 30 25 31" fill="none" stroke="#E8522F"/>
        </g>
      )}
      {storeId === 'books' && (
        <g {...THIN_INK}>
          <path d="M10 19Q19 14 32 23Q45 14 54 19V46Q44 42 32 50Q21 42 10 46Z" fill="#FFF9E3" />
          <path d="M32 23V49M16 26l10 3m-10 5 10 3m12 0 10-3" fill="none"/>
          <path d="M39 20l7-2v13l-4-3-3 5Z" fill="#F3B93F"/>
        </g>
      )}
      {storeId === 'drinks' && (
        <g {...THIN_INK}>
          <path d="M19 24h26l-3 28H22z" fill="#FFF9E3" />
          <path d="M17.5 24h29" strokeWidth="4.2" />
          <path d="m35 24 5-14 5 2-5 12" fill={visual.second} />
          <path d="M24 38c4-3 7-3 11 0s7 3 10 0" fill="none" stroke={visual.accentStrong} />
          <circle cx="29" cy="45" r="2.2" fill="#17353B" stroke="none" />
          <circle cx="37" cy="46" r="2.2" fill="#17353B" stroke="none" />
        </g>
      )}
      {storeId === 'stationery' && (
        <g transform="rotate(33 32 32)" {...THIN_INK}>
          <rect x="25" y="11" width="14" height="35" rx="4" fill="#FFF9E3" />
          <path d="M27 15h10" stroke={visual.second} strokeWidth="4" />
          <path d="M25 46h14l-7 11z" fill="#F3B93F" />
          <path d="m32 51 0 6" />
          <path d="M25 21h14" stroke="#E8522F" strokeWidth="3.2" />
        </g>
      )}
      {storeId === 'convenience' && (
        <g {...THIN_INK}>
          <path d="M14 25h36l4 9H10z" fill="#F3B93F" />
          <path d="M19 34h26v18H19z" fill="#FFF9E3" />
          <path d="M23 25v9M32 25v9M41 25v9M19 43h26" />
          <path d="M27 34h10v9H27z" fill={visual.accentSoftDeep} stroke={visual.accentStrong} />
          <path d="M24 22v-6M40 22v-6" />
        </g>
      )}
    </svg>
  );
}

export function ProductGlyph({
  productId,
  size = 58,
  className,
}: {
  productId: ProductId;
  size?: number;
  className?: string;
}) {
  const body = (() => {
    switch (productId) {
      case 'cola':
        return { bg: '#FFD7C8', node: (
          <g {...THIN_INK}>
            <path d="M19 12h26l4 7v29l-4 6H19l-4-6V19z" fill="#E8522F"/>
            <path d="M18 12h28M19 54h26" strokeWidth="5"/>
            <path d="M20 34q3-8 12-3t12-4" stroke="#FFF9E3" strokeWidth="5" fill="none"/>
            <circle cx="26" cy="22" r="3" fill="#F3B93F" stroke="none"/>
            <circle cx="40" cy="42" r="4" fill="#F3B93F" stroke="none"/>
          </g>
        ) };
      case 'sports-drink':
        return { bg: '#D9F0DF', node: (
          <g {...THIN_INK}>
            <path d="M25 15h14l2 6q10 3 5 16l1 13q0 5-6 5H23q-6 0-6-5l1-13q-5-13 5-16z" fill="#54C2BB"/>
            <path d="M24 10h16v7H24zM16 31h31M18 45h28" fill="#F3B93F"/>
            <path d="M33 23 23 39h8l-1 10 12-18h-8l2-8z" fill="#FFDA68"/>
          </g>
        ) };
      case 'eraser':
        return { bg: '#FFE1D3', node: (
          <g {...THIN_INK} transform="rotate(-32 32 32)">
            <rect x="10" y="19" width="42" height="25" rx="5" fill="#FFADA8"/>
            <path d="M11 39h40M24 19v25h19V19Z" fill="#2856C7"/>
            <path d="M29 28h9m-9 7h5" stroke="#FFF9E3"/>
            <path d="m11 51 4 1m4-3 3 2" stroke="#E8522F"/>
          </g>
        ) };
      case 'correction-tape':
        return { bg: '#DDE6FF', node: (
          <g {...THIN_INK}>
            <path d="m47 38 9 7-4 5-9-6z" fill="#F3B93F"/>
            <path d="M45 46Q4 54 10 25Q16 3 37 18L51 36Q54 44 45 46Z" fill="#FFF9E3"/>
            <circle cx="25" cy="30" r="10" fill="#77C8C5"/>
            <circle cx="25" cy="30" r="3" fill="#FFF9E3"/>
            <circle cx="41" cy="37" r="5" fill="#E8522F"/>
          </g>
        ) };
      case 'instant-noodles':
        return { bg: '#FFF0C2', node: (
          <g {...THIN_INK}>
            <path d="M13 25h38l-5 27Q32 57 18 52Z" fill="#E8522F"/>
            <ellipse cx="32" cy="24" rx="21" ry="6" fill="#F3B93F"/>
            <path d="M20 24q3-4 7 0t7 0t6 0m-8-4L51 6M38 21l19-9" fill="none"/>
            <path d="M23 38q4-5 9 0t9 0m-16 6h14" stroke="#FFF9E3" fill="none"/>
          </g>
        ) };
      case 'chocolate':
        return { bg: '#FFE2DE', node: (
          <g {...THIN_INK} transform="rotate(22 32 32)">
            <path d="M17 9h30v44H17z" fill="#A7644A"/>
            <path d="M17 21h30M32 9v24" stroke="#573D39"/>
            <path d="M15 29l18 6 16-7v27H15z" fill="#6F4F91"/>
            <path d="M15 29l18 6 16-7-7 12-9-5-11 4z" fill="#FFF9E3"/>
            <path d="M24 46h15" stroke="#F3B93F"/>
          </g>
        ) };
      case 'apple':
        return { bg: '#FFE1D3', node: (
          <g {...THIN_INK}>
            <path d="M32 23Q26 12 21 13M31 20Q30 6 47 9Q43 24 31 20Z" fill="#7CB664"/>
            <path d="M32 24C13 10 4 36 19 52Q24 57 32 54C51 62 61 23 44 21Q38 19 32 24Z" fill="#E84645"/>
            <path d="M19 35q0-6 5-7" stroke="#FFF9E3" strokeWidth="4" fill="none"/>
          </g>
        ) };
      case 'banana':
        return { bg: '#FFF0C2', node: (
          <g {...THIN_INK}>
            <path d="M41 10h7v8Q67 52 18 54L9 49Q40 43 41 18Z" fill="#EFAB36"/>
            <path d="M41 10l-2 12Q36 44 9 42l2 6q36 6 36-27l1-11z" fill="#FFDB54"/>
            <path d="M10 43l2 5M40 11h8" strokeWidth="4"/>
          </g>
        ) };
      case 'orange':
        return { bg: '#FFF0C2', node: (
          <g {...THIN_INK}>
            <circle cx="32" cy="35" r="20" fill="#FF9D32"/>
            <path d="M33 18q6-15 20-7-4 10-20 7l-8-7" fill="#8ABD62"/>
            <path d="M19 34q1-7 7-10" stroke="#FFE09E" strokeWidth="4" fill="none"/>
            <path d="M41 43h.1M36 47h.1M44 37h.1" stroke="#A14F22"/>
          </g>
        ) };
      case 'grapes':
        return { bg: '#E8E2F7', node: (
          <g {...THIN_INK}>
            <path d="M31 24Q35 14 41 9M34 19Q19 3 12 15Q19 27 34 19Z" fill="#82B55B"/>
            {[[32,49],[24,38],[40,38],[17,27],[47,27],[32,26]].map(([x,y], i) => (
              <g key={x + '-' + y}>
                <circle cx={x} cy={y} r="8" fill={i % 2 ? '#8967AF' : '#A37AC5'}/>
                <circle cx={x - 2} cy={y - 2} r="2" stroke="none" fill="#E8E2F7"/>
              </g>
            ))}
          </g>
        ) };
      case 'strawberry':
        return { bg: '#FFDCD8', node: (
          <g {...THIN_INK}>
            <path d="M32 56C24 56 9 32 13 23C17 14 47 14 51 23C56 33 39 56 32 56Z" fill="#E94B58"/>
            <path d="M29 16 32 7l5 9 12-4-7 9 5 5-12-2-5 5-3-7-12 3 7-6-6-7z" fill="#80B862"/>
            <path d="M22 31v2m17-2v2m-9 2v2m4 6v2" stroke="#FFE7A9"/>
          </g>
        ) };
      case 'textbook':
      case 'novel':
      case 'comic':
      case 'magazine':
      case 'workbook': {
        const covers = {
          textbook: '#3463C2', novel: '#5C457F', comic: '#F9C24E',
          magazine: '#EA6E57', workbook: '#48A080',
        };
        return { bg: '#EBE6F6', node: (
          <g {...THIN_INK} transform="rotate(-7 32 32)">
            <rect x="14" y="10" width="36" height="46" rx="4" fill="#FFF9E3"/>
            <rect x="14" y="9" width="36" height="42" rx="3" fill={covers[productId]}/>
            <path d="M20 10v40" opacity=".45"/>
            {productId === 'textbook' && <>
              <path d="M25 18h19v9H25z" fill="#FFF9E3"/>
              <path d="M27 42h16L27 31z" fill="#FFCD54"/>
            </>}
            {productId === 'novel' && <>
              <path d="M38 15q-4 13 8 12-8 9-16 1-4-10 8-13" fill="#FFCD54"/>
              <path d="M23 45l9-10 5 6 5-5 5 9" fill="#F8D7D4"/>
            </>}
            {productId === 'comic' && <>
              <path d="m25 19 7 4 6-7 1 8 8 1-4 7 3 8-8-1-5 7-4-8-7-3 5-6z" fill="#F26C56"/>
              <path d="M35 26v6m0 4h.1" stroke="#FFF9E3"/>
            </>}
            {productId === 'magazine' && <>
              <path d="M25 17h19" stroke="#FFF9E3" strokeWidth="5"/>
              <circle cx="34" cy="33" r="9" fill="#F3B93F"/>
              <path d="M25 44l17-15 5 15z" fill="#2D836E"/>
            </>}
            {productId === 'workbook' && <>
              <path d="M24 16h21v28H24z" fill="#FFF9E3"/>
              <path d="M29 24h11m-11 6h11m-11 6h7"/>
              <path d="m37 39 3 3 6-8" stroke="#CF405D" fill="none"/>
            </>}
          </g>
        ) };
      }
      case 'water':
        return {
          bg: '#DDE6FF',
          node: (
            <>
              <rect x="27" y="9" width="10" height="8" rx="2" fill="#17353B" {...THIN_INK} />
              <path
                d="M27 17h10v6c6 2 8 6 8 12v15c0 4-3 7-7 7H26c-4 0-7-3-7-7V35c0-6 2-10 8-12z"
                fill="#F9FCFF"
                {...THIN_INK}
              />
              <rect x="21" y="33" width="22" height="15" rx="3" fill="#2856C7" {...THIN_INK} />
              <path d="M24 40c3-3 5-3 8 0s5 3 8 0" fill="none" stroke="#FFF9E3" strokeWidth="2.2" strokeLinecap="round" />
            </>
          ),
        };
      case 'lemon-tea':
        return {
          bg: '#FFF0C2',
          node: (
            <>
              <rect x="27" y="8" width="10" height="8" rx="2" fill="#17353B" {...THIN_INK} />
              <path
                d="M27 16h10v7c6 2 8 6 8 12v15c0 4-3 7-7 7H26c-4 0-7-3-7-7V35c0-6 2-10 8-12z"
                fill="#F7C84B"
                {...THIN_INK}
              />
              <rect x="21" y="31" width="22" height="19" rx="3" fill="#FFF9E3" {...THIN_INK} />
              <circle cx="32" cy="40.5" r="7" fill="#F3B93F" {...THIN_INK} />
              <path d="M32 34v13M26 40.5h12" stroke="#17353B" strokeWidth="1.8" />
              <path d="m32 40 4-4" stroke="#17353B" strokeWidth="1.8" strokeLinecap="round" />
            </>
          ),
        };
      case 'box-milk':
        return {
          bg: '#FFE1D3',
          node: (
            <>
              <path d="m17 24 16-11 15 11v27H17z" fill="#FFF9E3" {...THIN_INK} />
              <path d="m17 24 16 4 15-4M33 28v23" fill="none" {...THIN_INK} />
              <path d="M34 16 42 7l5 3-8 10" fill="#E8522F" {...THIN_INK} />
              <rect x="21" y="34" width="10" height="10" rx="2.5" fill="#2856C7" />
              <path d="M40 36c2 0 3 2 3 3.5S41.5 43 40 43z" fill="#E8522F" />
              <path d="m23 38 3 3 3-5" fill="none" stroke="#FFF9E3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </>
          ),
        };
      case 'gel-pen':
        return {
          bg: '#FFE1D3',
          node: (
            <g transform="rotate(35 32 32)" {...THIN_INK}>
              <rect x="25" y="10" width="14" height="36" rx="4" fill="#FFF9E3" />
              <rect x="25" y="10" width="14" height="13" rx="4" fill="#E8522F" />
              <path d="M25 21h14" />
              <path d="M27 16h10" stroke="#FFF9E3" strokeWidth="2.2" />
              <path d="M25 46h14l-7 10z" fill="#F3B93F" />
              <path d="m32 51 0 5" />
              <path d="M39 19v11" stroke="#2856C7" strokeWidth="3.6" />
            </g>
          ),
        };
      case 'notebook':
        return {
          bg: '#FFE1D3',
          node: (
            <>
              <rect x="17" y="11" width="35" height="44" rx="4" fill="#E8522F" {...THIN_INK} />
              <rect x="17" y="11" width="8" height="44" rx="3" fill="#B53822" {...THIN_INK} />
              <rect x="29" y="25" width="18" height="14" rx="2" fill="#FFF9E3" />
              <path d="M32 30h12M32 34h8" stroke="#B53822" strokeWidth="2" strokeLinecap="round" />
              {[18, 25, 32, 39, 46].map((y) => (
                <circle key={y} cx="17" cy={y} r="3.2" fill="#FFF9E3" {...THIN_INK} />
              ))}
              <path d="M45 11v15l4-3 4 3V11z" fill="#F3B93F" {...THIN_INK} />
            </>
          ),
        };
      case 'folder':
        return {
          bg: '#FFF0C2',
          node: (
            <>
              <rect x="20" y="12" width="31" height="38" rx="3" fill="#FFF9E3" {...THIN_INK} />
              <path d="M11 25q0-4 4-4h13l5 7h20q4 0 4 4v21q0 4-4 4H15q-4 0-4-4z" fill="#2856C7" {...THIN_INK} />
              <path d="M16 36h27M16 42h18" stroke="#FFF9E3" strokeWidth="2.4" strokeLinecap="round" />
              <path d="m27 17 8 8M24 24l6-4" stroke="#E8522F" strokeWidth="2.6" strokeLinecap="round" />
            </>
          ),
        };
      case 'bread':
        return {
          bg: '#D9F0DF',
          node: (
            <>
              <path d="M11 36c0-11 9-19 21-19s21 8 21 19v9c0 4-3 7-7 7H18c-4 0-7-3-7-7z" fill="#F3B93F" {...THIN_INK} />
              <path d="M21 29c3-2 5-2 8 0M31 25c3-2 5-2 8 0M42 29c2-2 4-2 6-1" fill="none" stroke="#B53822" strokeWidth="3" strokeLinecap="round" />
              <path d="M12 39c12 4 28 4 40 0" fill="none" stroke="#17353B" strokeWidth="2.2" opacity=".45" />
            </>
          ),
        };
      case 'bottled-milk':
        return {
          bg: '#D9F0DF',
          node: (
            <>
              <rect x="21" y="9" width="22" height="10" rx="3" fill="#2E8B6C" {...THIN_INK} />
              <path d="M25 19h14v9c6 2 8 6 8 12v11c0 4-3 7-7 7H24c-4 0-7-3-7-7V40c0-6 2-10 8-12z" fill="#FFF9E3" {...THIN_INK} />
              <rect x="21" y="36" width="22" height="16" rx="3" fill="#1C6B53" {...THIN_INK} />
              <path d="M32 39c2.2 2.8 4.5 5 4.5 7a4.5 4.5 0 0 1-9 0c0-2 2.3-4.2 4.5-7z" fill="#FFF9E3" />
              <path d="M26 26c2-1 4-1.5 6-1.5" fill="none" stroke="#17353B" strokeWidth="2.2" strokeLinecap="round" opacity=".5" />
            </>
          ),
        };
      case 'chips':
        return {
          bg: '#FCE7A4',
          node: (
            <>
              <path d="M19 15q5-5 9 0 4-5 9 0 4-5 9 0v37H19z" fill="#2E8B6C" {...THIN_INK} />
              <path d="M19 15q5-5 9 0 4-5 9 0 4-5 9 0" fill="none" stroke="#17353B" strokeWidth="2.7" strokeLinecap="round" />
              <ellipse cx="33" cy="32" rx="13" ry="10" fill="#F3B93F" {...THIN_INK} />
              <path d="M26 33c2-4 6-5 10-1M28 21v4M38 21v4" fill="none" stroke="#17353B" strokeWidth="2.3" strokeLinecap="round" />
              <path d="M20 47q13 4 26 0" fill="none" stroke="#FFF9E3" strokeWidth="2.2" strokeLinecap="round" opacity=".8" />
              <circle cx="45" cy="48" r="3.2" fill="#F3B93F" {...THIN_INK} />
              <circle cx="24" cy="51" r="2.4" fill="#F3B93F" {...THIN_INK} />
            </>
          ),
        };
    }
  })();

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="2" y="2" width="60" height="60" rx="17" fill={body.bg} />
      {body.node}
    </svg>
  );
}

export function EventGlyph({
  eventId,
  kind,
  size = 68,
  className,
}: {
  eventId: EventId;
  kind: EventKind;
  size?: number;
  className?: string;
}) {
  const palette = EVENT_KIND_VISUALS[kind];
  const art = (() => {
    switch (eventId) {
      case 'registration-day':
        return <g {...THIN_INK}>
          <path d="M24 21Q24 3 40 12V22" fill="none"/>
          <rect x="14" y="16" width="36" height="37" rx="9" fill="#E8522F"/>
          <rect x="20" y="32" width="24" height="16" rx="4" fill="#F3B93F"/>
          <path d="M24 37h15m-11-14h8" stroke="#FFF9E3"/>
        </g>;
      case 'reading-festival':
        return <g {...THIN_INK}>
          <path d="M9 18q13-4 23 5 11-9 23-5v29q-11-5-23 3-11-8-23-3z" fill="#FFF9E3"/>
          <path d="M32 23v27M15 26l11 3m-11 5 11 3" fill="none"/>
          <path d="M39 17l8-2v20l-4-4-4 5z" fill="#E8522F"/>
        </g>;
      case 'spring-trip':
        return <g {...THIN_INK}>
          <rect x="8" y="20" width="48" height="27" rx="6" fill="#F3B93F"/>
          <path d="M14 25h35v11H14zM26 25v11m11-11v11" fill="#DDE6FF"/>
          <circle cx="18" cy="47" r="5" fill="#FFF9E3"/><circle cx="46" cy="47" r="5" fill="#FFF9E3"/>
          <path d="M17 20v-8h21v8m-14-8v7" fill="#E8522F"/>
        </g>;
      case 'boarding-weekend':
        return <g {...THIN_INK}>
          <path d="M7 28 31 9l25 19H7z" fill="#E8522F"/>
          <path d="M14 28h36v24H14z" fill="#FFF9E3"/>
          <path d="M20 34h7v7h-7zM36 34h8v18h-8z" fill="#F3B93F"/>
          <path d="M47 9q-1 6 8 7-6 5-11 0-3-5 3-7" fill="#FFCB56"/>
        </g>;
      case 'sports-meet':
        return (
          <>
            <circle cx="47" cy="17" r="7" fill="#F3B93F" {...THIN_INK} />
            <path d="M17 53V15" {...THIN_INK} />
            <path d="M19 18h25l-5 9 5 10H19z" fill="#E8522F" {...THIN_INK} />
            <path d="M9 54c11-5 32-5 46 0" fill="none" {...THIN_INK} />
            <path d="m34 12 1.7 3.7 4 .5-3 2.7.8 4-3.5-2-3.5 2 .8-4-3-2.7 4-.5z" fill="#FFF9E3" stroke="#17353B" strokeWidth="2" strokeLinejoin="round" />
          </>
        );
      case 'rain':
        return (
          <>
            <path d="M22 37c-7 0-11-4-11-9s4-9 9-9c2-7 8-11 15-10 6 1 11 6 11 12 5 0 9 4 9 8s-4 8-9 8z" fill="#DDE6FF" {...THIN_INK} />
            <path d="m21 44-3 7M33 44l-3 7M45 44l-3 7M27 53l-1.5 4M39 53l-1.5 4" fill="none" stroke="#2856C7" strokeWidth="4" strokeLinecap="round" />
          </>
        );
      case 'finals-week':
        return (
          <>
            <rect x="16" y="9" width="30" height="41" rx="3" fill="#FFF9E3" {...THIN_INK} />
            <path d="M23 19h16M23 26h16M23 33h10" stroke="#2856C7" strokeWidth="3" strokeLinecap="round" />
            <path d="m34 45 5 5 10-12" fill="none" stroke="#E8522F" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M46 11v10l4-3 4 3V11z" fill="#F3B93F" {...THIN_INK} />
          </>
        );
      case 'culture-festival':
        return (
          <>
            <path d="M7 20Q32 33 57 18" fill="none" stroke="#17353B" strokeWidth="3" strokeLinecap="round" />
            <path d="m14 23 8 2-4 10z" fill="#E8522F" {...THIN_INK} />
            <path d="m26 28 8 1-4 11z" fill="#F3B93F" {...THIN_INK} />
            <path d="m38 29 8-1-3 11z" fill="#2856C7" {...THIN_INK} />
            <path d="M48 43v10a4 4 0 1 1-3-3.9V42l9-3v9a4 4 0 1 1-3-3.9" fill="#17353B" stroke="#17353B" strokeWidth="2.8" strokeLinejoin="round" />
            <path d="m15 46 1.5 3.2 3.5.5-2.5 2.4.6 3.4-3.1-1.7-3.1 1.7.6-3.4L10 50l3.5-.5z" fill="#F3B93F" />
          </>
        );
      case 'heatwave':
        return (
          <>
            <circle cx="32" cy="32" r="11" fill="#E8522F" {...THIN_INK} />
            <path d="M32 9v7M32 48v7M9 32h7M48 32h7M15.7 15.7l5 5M43.3 43.3l5 5M48.3 15.7l-5 5M20.7 43.3l-5 5" fill="none" stroke="#17353B" strokeWidth="4" strokeLinecap="round" />
            <path d="M27 33c4-1 7-1 10 0M27 37c4 1 7 1 10 0" fill="none" stroke="#FFF9E3" strokeWidth="2" strokeLinecap="round" />
          </>
        );
      case 'club-recruitment':
        return (
          <>
            <path d="M12 29h10l24-11v30L22 37H12z" fill="#2856C7" {...THIN_INK} />
            <path d="M22 37v14l8 1V39" fill="#F3B93F" {...THIN_INK} />
            <path d="M49 24c6 2 6 16 0 18M50 16c10 3 10 30 0 34" fill="none" stroke="#E8522F" strokeWidth="3" strokeLinecap="round" />
            <path d="M19 29v8" stroke="#FFF9E3" strokeWidth="3" strokeLinecap="round" />
          </>
        );
      case 'power-outage':
        return (
          <>
            <circle cx="32" cy="32" r="25" fill="#17353B" fillOpacity=".08" stroke="#17353B" strokeWidth="2.7" strokeDasharray="3 5" />
            <path d="m36 9-15 26h11l-3 20 16-28H33z" fill="#F3B93F" {...THIN_INK} />
            <path d="m44 14 4-4M49 22l5-2M48 39l5 3" fill="none" stroke="#E8522F" strokeWidth="3.4" strokeLinecap="round" />
          </>
        );
      case 'cafeteria-closed':
        return (
          <>
            <circle cx="32" cy="33" r="25" fill="#FFF9E3" fillOpacity=".65" stroke="#17353B" strokeWidth="3" />
            <path d="M15 39c1-11 8-18 17-18s16 7 17 18z" fill="#E8522F" {...THIN_INK} />
            <path d="M11 41h42M27 17a2.5 2.5 0 0 1 5 0v4h-5z" fill="#F3B93F" {...THIN_INK} />
            <path d="M20 21c-2-3-2-5 0-8M29 16c-2-3-2-5 0-8M39 19c-2-3-2-5 0-8" fill="none" stroke="#17353B" strokeWidth="2.5" strokeLinecap="round" opacity=".55" />
            <path d="M14 50 50 15" stroke="#FFF9E3" strokeWidth="8" strokeLinecap="round" />
            <path d="M14 50 50 15" stroke="#17353B" strokeWidth="4.6" strokeLinecap="round" />
          </>
        );
    }
  })();

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="2" y="2" width="60" height="60" rx="18" fill={palette.soft} />
      {art}
    </svg>
  );
}
