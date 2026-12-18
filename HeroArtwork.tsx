import React from 'react';

export const HeroArtwork: React.FC = () => {
  return (
    <div className="relative mx-auto flex w-full max-w-[540px] items-center justify-center select-none">
      {/* Warm golden cinematic spotlight halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle_at_55%_45%,rgba(223,177,107,0.34),rgba(200,138,59,0.12)_48%,transparent_72%)] blur-xl"
      />

      <svg
        viewBox="0 0 560 410"
        className="relative z-10 h-auto w-full drop-shadow-[0_22px_34px_rgba(14,7,4,0.65)]"
        role="img"
        aria-label="Cinema illustration featuring a vintage film reel, flowing film strips, overflowing caramel popcorn bucket, and clapperboard reading Lights. Camera. Action!"
      >
        <defs>
          <linearGradient id="goldMetal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F6DAA2" />
            <stop offset="45%" stopColor="#C88A3B" />
            <stop offset="100%" stopColor="#7C4D1B" />
          </linearGradient>
          <linearGradient id="darkFilm" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3B2115" />
            <stop offset="100%" stopColor="#190C06" />
          </linearGradient>
          <linearGradient id="bucketCream" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FAF0DD" />
            <stop offset="100%" stopColor="#DFC7A0" />
          </linearGradient>
          <linearGradient id="bucketChoc" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5C311C" />
            <stop offset="100%" stopColor="#2F170D" />
          </linearGradient>
          <linearGradient id="clapperSlate" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3A2116" />
            <stop offset="100%" stopColor="#1E0F09" />
          </linearGradient>
        </defs>

        {/* Sweeping Film Strip Ribbon in Background */}
        <g opacity="0.95">
          <path
            d="M28 295 C105 220, 175 110, 295 85 C405 62, 470 120, 535 72 L548 122 C475 170, 400 112, 305 135 C195 162, 130 265, 52 340 Z"
            fill="url(#darkFilm)"
            stroke="#C88A3B"
            strokeWidth="2"
          />
          {/* Film strip frames */}
          <g fill="#E5BE82" opacity="0.28">
            <rect x="86" y="254" width="28" height="20" rx="2" transform="rotate(-42 86 254)" />
            <rect x="130" y="210" width="28" height="20" rx="2" transform="rotate(-38 130 210)" />
            <rect x="178" y="168" width="28" height="20" rx="2" transform="rotate(-30 178 168)" />
            <rect x="232" y="132" width="28" height="20" rx="2" transform="rotate(-18 232 132)" />
            <rect x="290" y="108" width="28" height="20" rx="2" transform="rotate(-8 290 108)" />
            <rect x="352" y="102" width="28" height="20" rx="2" transform="rotate(6 352 102)" />
            <rect x="412" y="112" width="28" height="20" rx="2" transform="rotate(2 412 112)" />
            <rect x="470" y="100" width="28" height="20" rx="2" transform="rotate(-14 470 100)" />
          </g>
          {/* Sprocket dots along ribbon */}
          <g fill="#FAF0DD" opacity="0.72">
            <circle cx="72" cy="272" r="2.5" />
            <circle cx="102" cy="240" r="2.5" />
            <circle cx="136" cy="205" r="2.5" />
            <circle cx="174" cy="172" r="2.5" />
            <circle cx="218" cy="140" r="2.5" />
            <circle cx="266" cy="112" r="2.5" />
            <circle cx="322" cy="96" r="2.5" />
            <circle cx="380" cy="94" r="2.5" />
            <circle cx="436" cy="100" r="2.5" />
            <circle cx="494" cy="88" r="2.5" />
          </g>
        </g>

        {/* Ornate Film Reel (Back Left) */}
        <g transform="translate(115, 132)">
          <circle cx="0" cy="0" r="76" fill="#23120B" stroke="url(#goldMetal)" strokeWidth="6" />
          <circle cx="0" cy="0" r="64" fill="#3A2014" stroke="#DFB16B" strokeWidth="1.5" opacity="0.9" />
          {/* Reel cutouts */}
          <circle cx="0" cy="-36" r="14" fill="#1E0F09" stroke="#C88A3B" strokeWidth="1.8" />
          <circle cx="34" cy="-11" r="14" fill="#1E0F09" stroke="#C88A3B" strokeWidth="1.8" />
          <circle cx="21" cy="29" r="14" fill="#1E0F09" stroke="#C88A3B" strokeWidth="1.8" />
          <circle cx="-21" cy="29" r="14" fill="#1E0F09" stroke="#C88A3B" strokeWidth="1.8" />
          <circle cx="-34" cy="-11" r="14" fill="#1E0F09" stroke="#C88A3B" strokeWidth="1.8" />
          {/* Center hub */}
          <circle cx="0" cy="0" r="15" fill="url(#goldMetal)" />
          <circle cx="0" cy="0" r="5" fill="#23120B" />
        </g>

        {/* Large Popcorn Bucket (Center-Right Hero Prop) */}
        <g transform="translate(222, 108)">
          {/* Fluffy Golden Buttered Popcorn Mound */}
          <g>
            {/* Back kernels */}
            <circle cx="46" cy="52" r="19" fill="#E3B364" />
            <circle cx="76" cy="34" r="22" fill="#F0CA83" />
            <circle cx="110" cy="28" r="24" fill="#F7DBA0" />
            <circle cx="144" cy="40" r="21" fill="#E8BA6E" />
            <circle cx="164" cy="58" r="18" fill="#D59E4B" />
            {/* Mid kernels */}
            <circle cx="32" cy="68" r="18" fill="#F6D799" />
            <circle cx="62" cy="54" r="21" fill="#FCE8BC" />
            <circle cx="96" cy="44" r="23" fill="#FFF2D4" />
            <circle cx="132" cy="50" r="22" fill="#F9DFAA" />
            <circle cx="158" cy="70" r="17" fill="#F3CE8B" />
            {/* Front detailed puffs */}
            <circle cx="48" cy="74" r="16" fill="#FFF3D8" />
            <circle cx="80" cy="64" r="20" fill="#FFF7E4" />
            <circle cx="114" cy="62" r="21" fill="#FFE8B6" />
            <circle cx="144" cy="72" r="17" fill="#FFF1CF" />
            {/* Caramel drizzle highlights */}
            <circle cx="88" cy="48" r="7" fill="#C88A3B" opacity="0.4" />
            <circle cx="122" cy="56" r="8" fill="#C88A3B" opacity="0.35" />
            <circle cx="56" cy="64" r="6" fill="#C88A3B" opacity="0.35" />
          </g>

          {/* Tapered Striped Popcorn Bucket Body */}
          <g>
            {/* Base silhouette */}
            <polygon
              points="14,76 180,76 154,254 40,254"
              fill="url(#bucketCream)"
              stroke="#C88A3B"
              strokeWidth="2.5"
            />
            {/* Chocolate vertical stripes */}
            <polygon points="34,76 58,76 58,254 44,254" fill="url(#bucketChoc)" />
            <polygon points="82,76 112,76 108,254 86,254" fill="url(#bucketChoc)" />
            <polygon points="136,76 160,76 148,254 132,254" fill="url(#bucketChoc)" />
            {/* Bucket top rim */}
            <rect x="8" y="68" width="178" height="16" rx="8" fill="#C88A3B" stroke="#F6DAA2" strokeWidth="1.5" />
            {/* Vintage Cinema Crest Label on Bucket */}
            <ellipse cx="97" cy="162" rx="44" ry="32" fill="#2A150D" stroke="#DFB16B" strokeWidth="2.5" />
            <ellipse cx="97" cy="162" rx="38" ry="26" fill="none" stroke="#DFB16B" strokeWidth="1" strokeDasharray="3 2" />
            <text
              x="97"
              y="158"
              textAnchor="middle"
              fill="#FAF0DD"
              fontSize="12"
              fontWeight="700"
              fontFamily="Playfair Display, Georgia, serif"
            >
              CINEMA
            </text>
            <text
              x="97"
              y="174"
              textAnchor="middle"
              fill="#DFB16B"
              fontSize="9.5"
              fontWeight="600"
              letterSpacing="1.6"
            >
              POPCORN
            </text>
          </g>
        </g>

        {/* Cinema Clapperboard (Front Right) with "Lights. Camera. Action!" */}
        <g transform="translate(328, 224) rotate(-8)">
          {/* Open Top Clapper Arm */}
          <g transform="translate(0, -24) rotate(-14)">
            <rect x="0" y="0" width="196" height="24" rx="3" fill="#2A160D" stroke="#DFB16B" strokeWidth="1.5" />
            <polygon points="16,0 38,0 26,24 4,24" fill="#F5EBD9" />
            <polygon points="58,0 80,0 68,24 46,24" fill="#F5EBD9" />
            <polygon points="100,0 122,0 110,24 88,24" fill="#F5EBD9" />
            <polygon points="142,0 164,0 152,24 130,24" fill="#F5EBD9" />
          </g>

          {/* Clapperboard Main Hinge Bar */}
          <rect x="0" y="0" width="196" height="22" rx="3" fill="#24120B" stroke="#DFB16B" strokeWidth="1.5" />
          <polygon points="12,0 34,0 44,22 22,22" fill="#F5EBD9" />
          <polygon points="54,0 76,0 86,22 64,22" fill="#F5EBD9" />
          <polygon points="96,0 118,0 128,22 106,22" fill="#F5EBD9" />
          <polygon points="138,0 160,0 170,22 148,22" fill="#F5EBD9" />

          {/* Main Slate Body */}
          <rect
            x="0"
            y="22"
            width="196"
            height="118"
            rx="6"
            fill="url(#clapperSlate)"
            stroke="#DFB16B"
            strokeWidth="2"
          />
          {/* Inner Chalk Border */}
          <rect
            x="10"
            y="32"
            width="176"
            height="98"
            rx="4"
            fill="none"
            stroke="#F5EBD9"
            strokeOpacity="0.28"
            strokeWidth="1"
          />
          {/* Hinge Screw */}
          <circle cx="14" cy="11" r="4.5" fill="#DFB16B" />
          <circle cx="14" cy="11" r="1.8" fill="#24120B" />

          {/* Clapperboard Header Grid */}
          <line x1="10" y1="54" x2="186" y2="54" stroke="#F5EBD9" strokeOpacity="0.28" strokeWidth="1" />
          <line x1="72" y1="32" x2="72" y2="54" stroke="#F5EBD9" strokeOpacity="0.28" strokeWidth="1" />
          <line x1="132" y1="32" x2="132" y2="54" stroke="#F5EBD9" strokeOpacity="0.28" strokeWidth="1" />
          <text x="41" y="46" textAnchor="middle" fill="#DFB16B" fontSize="8.5" fontWeight="600" letterSpacing="1">
            SCENE 01
          </text>
          <text x="102" y="46" textAnchor="middle" fill="#DFB16B" fontSize="8.5" fontWeight="600" letterSpacing="1">
            TAKE 04
          </text>
          <text x="159" y="46" textAnchor="middle" fill="#DFB16B" fontSize="8.5" fontWeight="600" letterSpacing="1">
            ROLL A
          </text>

          {/* Exact Requested Text: "Lights. Camera. Action!" */}
          <text
            x="98"
            y="84"
            textAnchor="middle"
            fill="#FAF4E8"
            fontSize="16"
            fontWeight="700"
            fontFamily="Playfair Display, Georgia, serif"
          >
            Lights. Camera.
          </text>
          <text
            x="98"
            y="109"
            textAnchor="middle"
            fill="#DFB16B"
            fontSize="20"
            fontWeight="700"
            fontStyle="italic"
            fontFamily="Playfair Display, Georgia, serif"
          >
            Action!
          </text>
        </g>

        {/* Golden Sparkles & Warm Cinematic Starbursts */}
        <g fill="#FCE6B4">
          <path className="sparkle-twinkle" d="M210 66 L213 76 L223 79 L213 82 L210 92 L207 82 L197 79 L207 76 Z" />
          <path className="sparkle-twinkle" style={{ animationDelay: '0.8s' }} d="M448 48 L450.5 56 L458.5 58.5 L450.5 61 L448 69 L445.5 61 L437.5 58.5 L445.5 56 Z" />
          <path className="sparkle-twinkle" style={{ animationDelay: '1.5s' }} d="M168 310 L170.5 318 L178.5 320.5 L170.5 323 L168 331 L165.5 323 L157.5 320.5 L165.5 318 Z" />
          <path className="sparkle-twinkle" style={{ animationDelay: '2.2s' }} d="M492 178 L494 185 L501 187 L494 189 L492 196 L490 189 L483 187 L490 185 Z" />
          <circle cx="62" cy="212" r="2.8" opacity="0.85" />
          <circle cx="248" cy="48" r="2.4" opacity="0.75" />
          <circle cx="424" cy="182" r="2.2" opacity="0.8" />
          <circle cx="305" cy="364" r="2.6" opacity="0.7" />
        </g>
      </svg>
    </div>
  );
};
