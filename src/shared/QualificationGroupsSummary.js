import React from "react";

const joinWithOr = (names) => (names || []).filter(Boolean).join(" OR ");

/**
 * Readable qualification groups for position cards:
 * educations within a group joined by bold AND; groups joined by bold OR.
 * Specs / certifications within a row are alternatives → " OR ".
 */
const QualificationGroupsSummary = ({ groups, className = "" }) => {
  if (!groups?.length) {
    return (
      <div className={`position-education ${className}`.trim()}>
        <span className="fs-13 position-meta-label"><b>Education:</b> -</span>
      </div>
    );
  }

  // Shared horizontal inset (matches group content). Between-group OR adds the 1px border
  // so it lines up with AND / text inside the bordered boxes — no hardcoded pixel gaps.
  const groupPadX = "0.5rem";
  const groupBorder = "1px";
  const logicWordStyle = {
    letterSpacing: "0.04em",
    color: "var(--brand-primary, #1b5e3b)",
    fontSize: "0.72rem",
    fontWeight: 700,
    textAlign: "left",
  };

  return (
    <div className={`position-education ${className}`.trim()}>
      <div className="fs-13 mb-1 position-meta-label"><b>Education:</b></div>
      {groups.map((g, gi) => {
        const educations = g.educations || [];
        return (
          <React.Fragment key={gi}>
            {gi > 0 && (
              <div
                className="my-2"
                style={{
                  ...logicWordStyle,
                  paddingLeft: `calc(${groupBorder} + ${groupPadX})`,
                }}
              >
                OR
              </div>
            )}
            <div
              className="rounded py-2"
              style={{
                background: "#ffffff",
                border: `${groupBorder} solid #e8ebe9`,
                boxShadow: "0 0 0 1px rgba(255,255,255,0.6)",
                paddingLeft: groupPadX,
                paddingRight: groupPadX,
              }}
            >
              {educations.length === 0 && <span className="fs-13" style={{ color: "#5c6b63" }}>—</span>}
              {educations.map((e, ei) => {
                const specs = joinWithOr(e.specializationNames);
                const certs = joinWithOr(e.certificationNames);
                const title = e.educationQualificationName || "Education";
                return (
                  <React.Fragment key={ei}>
                    {ei > 0 && (
                      <div className="my-2" style={logicWordStyle}>
                        AND
                      </div>
                    )}
                    <div className="fs-13" style={{ color: "#2f3d36" }}>
                      <div>
                        {title}
                        {specs ? <span> · {specs}</span> : null}
                      </div>
                      {certs ? (
                        <div style={{ fontSize: "0.78rem", marginTop: 2, color: "#4a5a52" }}>
                          Certifications: {certs}
                        </div>
                      ) : null}
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};

export default QualificationGroupsSummary;
