const glyphPaths = [
  [
    "M5 19 22 9 39 19 22 29Z",
    "M5 24 22 14 39 24 22 34Z",
    "M5 29 22 19 39 29 22 39Z",
  ],
  ["M4 32 16 8H24L12 32Z", "M15 32 27 8H35L23 32Z", "M26 32 36 12H42L32 32Z"],
  ["M22 3 40 13 22 23 4 13Z", "M4 15 21 25V41L4 31Z", "M23 25 40 15V31L23 41Z"],
  [
    "M7 36 10 31 15 34 12 39Z",
    "M10 28 26 5 37 9 21 32Z",
    "M18 27 34 5 40 10 25 31Z",
  ],
] as const;
const inks = [
  ["#fff0bb", "#ffb544", "#fe762b"],
  ["#e7d8ff", "#ba9aff", "#8260ff"],
  ["#b8f7dd", "#64e4b8", "#13a77a"],
  ["#d2e8ff", "#7aadff", "#4572fd"],
] as const;

export function TaskGlyph({ index }: { index: number }) {
  return (
    <svg viewBox="0 0 44 44" aria-hidden="true">
      {glyphPaths[index]!.map((d, i) => (
        <path key={d} d={d} fill={inks[index]![i]} />
      ))}
    </svg>
  );
}

// Decorative covers illustrate the same workflow described in the adjacent text.
export function StageArt({ index }: { index: number }) {
  return (
    <svg
      viewBox="0 0 640 360"
      className="wm-stage-art"
      aria-hidden="true"
      focusable="false"
    >
      {index === 0 ? (
        <BriefCover />
      ) : index === 1 ? (
        <ProposalCover />
      ) : (
        <ProjectCover />
      )}
    </svg>
  );
}

function ScreenLabel({ color = "#fff" }: { color?: string }) {
  return (
    <g fill={color}>
      <path d="M24 19h9v5h-4v5h-5zm13 0h7v10h-5v-5h-2zm-5 10h6v7h-9v-4h3z" />
      <text x="51" y="32" fontWeight="650" fontSize="15">
        Workmesh
      </text>
    </g>
  );
}

function BriefCover() {
  return (
    <g>
      <rect width="640" height="360" fill="#090a0a" />
      <ScreenLabel />
      <text x="616" y="30" textAnchor="end" fill="#c5c4bf" fontSize="12">
        Project brief
      </text>
      <text x="36" y="124" fill="#bebdb8" fontSize="13" letterSpacing="2">
        PROJECT SCOPE
      </text>
      <text x="31" y="189" fill="white" fontSize="65" letterSpacing="-4">
        The brief.
      </text>
      <text x="36" y="233" fill="#cbc9c4" fontSize="16">
        Define the outcome and constraints.
      </text>
      <g transform="translate(449 202) rotate(-20)">
        {Array.from({ length: 17 }, (_, i) => (
          <path
            key={i}
            transform={`translate(${i * 1.9} ${-i * 2.2})`}
            d="m-87 46 87-114 90 114-90-36z"
            fill={i === 16 ? "#ffad36" : "#272726"}
            stroke={i % 4 === 0 ? "#ff9d30" : "#8a8174"}
            strokeWidth="1.2"
          />
        ))}
        <path d="m-57 11 87-114 0 139z" fill="#f9d291" />
      </g>
      <path d="M35 308H604" stroke="#373737" />
      <text x="36" y="334" fontSize="12" fill="#bebdb8">
        Outcome / Scope / Completion criteria
      </text>
    </g>
  );
}

function ProposalCover() {
  return (
    <g>
      <rect width="640" height="360" fill="#087948" />
      <ScreenLabel />
      <text x="614" y="31" fill="#dcffe9" textAnchor="end" fontSize="12">
        Pending review
      </text>
      <text
        x="320"
        y="104"
        fill="#edffd6"
        textAnchor="middle"
        fontSize="43"
        letterSpacing="-2"
      >
        Review the plan.
      </text>
      <text x="320" y="134" fill="#d5f5df" textAnchor="middle" fontSize="15">
        From the brief to a decision
      </text>
      {["Brief", "Draft", "Review", "Decision"].map((label, i) => {
        const x = 25 + i * 147,
          y = 284 - i * 29;
        return (
          <g key={label}>
            <path d={`M${x} ${y}l91 -22 42 18 -91 23z`} fill="#b4f097" />
            <path d={`M${x} ${y}l42 19v140l-42 -19z`} fill="#3caa69" />
            <path
              d={`M${x + 42} ${y + 19}l91 -23v140l-91 23z`}
              fill="#239359"
            />
            <text
              x={x + 58}
              y={y - 34}
              textAnchor="middle"
              fill="white"
              fontSize="13"
            >
              {label}
            </text>
            <circle cx={x + 61} cy={y - 5} r="15" fill="#defbc3" />
            <text
              x={x + 61}
              y={y}
              textAnchor="middle"
              fontSize="14"
              fill="#07472c"
            >
              {i + 1}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function ProjectCover() {
  return (
    <g>
      <rect width="640" height="360" fill="#111114" />
      <ScreenLabel />
      <text x="614" y="31" textAnchor="end" fill="#dedbe9" fontSize="12">
        Project workspace
      </text>
      <text x="29" y="101" fill="white" fontSize="42" letterSpacing="-2">
        Approved work
      </text>
      <text x="30" y="132" fill="#aaa7b3" fontSize="15">
        Task details
      </text>
      {[
        ["Owner", "Who is responsible"],
        ["Due date", "When the task is due"],
        ["Status", "Where work stands"],
        ["Dependencies", "What needs to finish first"],
      ].map(([label, detail], i) => (
        <g key={label} transform={`translate(30 ${154 + i * 48})`}>
          <rect width="580" height="39" rx="7" fill="#212126" />
          <circle cx="21" cy="19" r="6" fill={inks[i]![1]} />
          <text x="42" y="25" fill="#f5f2fa" fontSize="16">
            {label}
          </text>
          <text x="318" y="25" fill="#c8c4cd" fontSize="13">
            {detail}
          </text>
        </g>
      ))}
    </g>
  );
}
