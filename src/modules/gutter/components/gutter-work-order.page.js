"use client";

import { useState, useEffect, use, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Container,
  Row,
  Col,
  Form,
  Button,
  Card,
  Table,
} from "react-bootstrap";
import { calculateMaterials } from "@/modules/gutter/services/materialsCalculator";
import { toastError, toastInfo } from "@/shared/utils/toast";

const MAX_SIZE_ROWS = 4;
const MAX_DSP_ROWS = 8;

const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const toDisplay = (value) => {
  if (value === null || value === undefined || value === "") return "";
  return String(value);
};

const toWholeDisplay = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "0";
  return String(Math.round(parsed));
};

const toDecimalDisplay = (value, digits = 2) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "0";
  return parsed.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
};

export default function WorkOrderPage({ params }) {
  const { id } = use(params);
  const [project, setProject] = useState(null);
  const [workOrder, setWorkOrder] = useState({
    installerName: "",
    installDate: "",
    notes: "",
    installerSignature: "",
    signatureDate: "",
    downspoutAssignments: Array.from({ length: MAX_DSP_ROWS }, () => ""),
    gutterSize: "6 inch K-Style",
  });
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      const response = await fetch(`/api/gutter/projects?projId=${encodeURIComponent(id)}`, {
        method: "GET",
        cache: "no-store",
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.error || payload?.message || "Unable to load work-order data");
      }

      const header = payload?.projectHeader || null;
      if (header) {
        const colorMap = Object.fromEntries(
          (Array.isArray(payload?.colors) ? payload.colors : []).map((c) => [String(c.color_id), c.name])
        );
        const sections = (Array.isArray(payload?.projectSides) ? payload.projectSides : []).map((side) => ({
          color: colorMap[String(side.gutter_color_id)] || "--",
          downspoutColor:
            colorMap[String(side.downspout_color_id)] || colorMap[String(side.gutter_color_id)] || "--",
          sides: side.segments,
          length: side.length,
          height: side.height,
          downspoutQty: side.downspout_qty,
        }));

        setProject({
          projId: header.proj_id,
          customer: header.customer,
          projectName: header.project_name,
          projectAddress: header.project_address,
          date: header.date,
          sections,
        });
      } else {
        setProject(null);
      }
    } catch (error) {
      console.error("Failed to load work-order data", error);
      toastError("Error loading work-order data.", "Work Order");
      setProject(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);

    return () => clearTimeout(timer);
  }, [loadData]);

  const updateField = (field, value) => {
    setWorkOrder((prev) => ({ ...prev, [field]: value }));
  };

  const updateDownspoutAssignment = (index, value) => {
    setWorkOrder((prev) => {
      const next = Array.isArray(prev.downspoutAssignments)
        ? [...prev.downspoutAssignments]
        : Array.from({ length: MAX_DSP_ROWS }, () => "");
      next[index] = value;
      return {
        ...prev,
        downspoutAssignments: next,
      };
    });
  };

  const materials = useMemo(() => {
    if (!project?.sections) return null;

    return calculateMaterials({
      sections: (project.sections || []).map((section) => ({
        sides: section.sides,
        length: section.length,
        height: section.height,
        downspoutQty: section.downspoutQty,
        gutterColor: section.color,
        downspoutColor: section.downspoutColor,
      })),
    });
  }, [project]);

  const sectionRows = useMemo(() => {
    const rows = Array.isArray(project?.sections) ? project.sections.slice(0, MAX_SIZE_ROWS) : [];

    while (rows.length < MAX_SIZE_ROWS) {
      rows.push({
        length: "",
        height: "",
      });
    }

    return rows;
  }, [project]);

  const dspRows = useMemo(
    () => Array.from({ length: MAX_DSP_ROWS }, (_, index) => index + 1),
    []
  );

  const saveWorkOrder = async () => {
    toastInfo(
      "Work-order notes are not persisted yet because this relational schema has no dedicated work-order table/columns.",
      "Work Order"
    );
  };

  if (loading) return <Container className="py-4">Loading...</Container>;
  if (!project) return <Container className="py-4">Project not found.</Container>;

  return (
    <Container className="py-4" style={{ maxWidth: 1180 }}>
      <div className="d-flex align-items-center mb-3">
        <Link href={`/gutter/${id}`} className="back-link me-3">
          <i className="bi bi-arrow-left" aria-hidden="true" /> Back to Project
        </Link>
        <div>
          <h2 className="mb-0">Work Order</h2>
          <p className="text-muted mb-0">
            {project.projectName || project.projId}
          </p>
        </div>
      </div>

      <Card className="mb-3">
        <Card.Body className="p-3">
          <Row className="g-3 align-items-start">
            <Col lg={4}>
              <div className="border p-3 h-100">
                <h2 className="mb-1 fw-bold">Premium Gutters</h2>
                <p className="mb-0 fw-semibold">&amp; DOORS</p>
                <p className="small mb-0">sales.pdg@premiumsteelgroup.com</p>
                <p className="small mb-0">Phone: 817-502-2520</p>
              </div>
            </Col>

            <Col lg={8}>
              <div className="border">
                <div className="text-center py-2 fw-bold text-white" style={{ backgroundColor: "#111" }}>
                  Work Order
                </div>
                <div className="p-2">
                  <Table size="sm" bordered className="mb-2 align-middle">
                    <tbody>
                      <tr>
                        <td style={{ width: "34%" }} className="fw-semibold">DATE</td>
                        <td>{toDisplay(project.date)}</td>
                      </tr>
                      <tr>
                        <td className="fw-semibold">Customer PO#</td>
                        <td>{toDisplay(project.projId)}</td>
                      </tr>
                      <tr>
                        <td className="fw-semibold">Project Name</td>
                        <td>{toDisplay(project.projectName)}</td>
                      </tr>
                      <tr>
                        <td className="fw-semibold">Project Address</td>
                        <td>{toDisplay(project.projectAddress)}</td>
                      </tr>
                    </tbody>
                  </Table>

                  <Row className="g-2 mb-2">
                    <Col md={6}>
                      <Form.Group>
                        <Form.Label className="small mb-1">Installation Date</Form.Label>
                        <Form.Control
                          size="sm"
                          type="date"
                          value={workOrder.installDate}
                          onChange={(e) => updateField("installDate", e.target.value)}
                        />
                      </Form.Group>
                    </Col>
                    <Col md={6}>
                      <Form.Group>
                        <Form.Label className="small mb-1">Installer Name</Form.Label>
                        <Form.Control
                          size="sm"
                          value={workOrder.installerName}
                          onChange={(e) => updateField("installerName", e.target.value)}
                        />
                      </Form.Group>
                    </Col>
                  </Row>

                  <Table size="sm" bordered className="mb-2 align-middle">
                    <tbody>
                      <tr>
                        <td className="fw-semibold" style={{ width: "34%" }}>K-Style Gutter Color</td>
                        <td>{materials?.colors?.kStyleGutterColor || "--"}</td>
                      </tr>
                      <tr>
                        <td className="fw-semibold">Downspout Color</td>
                        <td>{materials?.colors?.downspoutColor || "--"}</td>
                      </tr>
                    </tbody>
                  </Table>
                </div>
              </div>
            </Col>
          </Row>

          <Row className="g-3 mt-1">
            <Col lg={6}>
              <Table size="sm" bordered className="align-middle mb-0">
                <thead>
                  <tr>
                    <th style={{ width: "20%" }}>Size</th>
                    <th style={{ width: "40%" }}>Length</th>
                    <th style={{ width: "40%" }}>Height</th>
                  </tr>
                </thead>
                <tbody>
                  {sectionRows.map((row, index) => (
                    <tr key={`section-${index}`}>
                      <td>{workOrder.gutterSize}</td>
                      <td>#{index + 1} Length: {toDisplay(row.length)}</td>
                      <td>#{index + 1} Height: {toDisplay(row.height)}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Col>

            <Col lg={6}>
              <Table size="sm" bordered className="align-middle mb-0">
                <thead>
                  <tr>
                    <th>Field</th>
                    <th style={{ width: "20%" }}>QTY</th>
                    <th style={{ width: "26%" }}>Color</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Gutter Coil 15&quot; (Total Ft / Total Lbs)</td>
                    <td>{toDecimalDisplay(materials?.gutterCoil?.totalFt)}</td>
                    <td>
                      {toDecimalDisplay(materials?.gutterCoil?.totalLbs)} / {materials?.gutterCoil?.color || "--"}
                    </td>
                  </tr>
                  <tr>
                    <td>Right End Caps - 6&quot; K-Style</td>
                    <td>{toWholeDisplay(materials?.endCaps?.right?.qty)}</td>
                    <td>{materials?.endCaps?.right?.color || "--"}</td>
                  </tr>
                  <tr>
                    <td>Left End Caps - 6&quot; K-Style</td>
                    <td>{toWholeDisplay(materials?.endCaps?.left?.qty)}</td>
                    <td>{materials?.endCaps?.left?.color || "--"}</td>
                  </tr>
                  <tr>
                    <td>3&quot; x 4&quot; Downpipe 10&apos;ft</td>
                    <td>{toWholeDisplay(materials?.downpipe?.qty)}</td>
                    <td>{materials?.downpipe?.color || "--"}</td>
                  </tr>
                  <tr>
                    <td>3&quot; x 4&quot; - 6&quot; One Piece Offset</td>
                    <td>{toWholeDisplay(materials?.onePieceOffset?.qty)}</td>
                    <td>{materials?.onePieceOffset?.color || "--"}</td>
                  </tr>
                  <tr>
                    <td>3&quot; x 4&quot; -(A) Elbow</td>
                    <td>{toWholeDisplay(materials?.elbow?.qty)}</td>
                    <td>{materials?.elbow?.color || "--"}</td>
                  </tr>
                  <tr>
                    <td>#8 x 1/2&quot; Zip Screws</td>
                    <td>{toWholeDisplay(materials?.zipScrews?.qty)}</td>
                    <td>{materials?.zipScrews?.color || "--"}</td>
                  </tr>
                  <tr>
                    <td>6&quot; Hidden Hangers</td>
                    <td>{toWholeDisplay(materials?.internal?.hiddenHangers)}</td>
                    <td>Auto</td>
                  </tr>
                </tbody>
              </Table>
            </Col>
          </Row>

          <Row className="g-3 mt-2">
            <Col lg={7}>
              <Table size="sm" bordered className="align-middle mb-0">
                <tbody>
                  <tr>
                    <td className="fw-semibold" style={{ width: "28%" }}>Installer Signature</td>
                    <td>
                      <Form.Control
                        size="sm"
                        value={workOrder.installerSignature}
                        onChange={(e) => updateField("installerSignature", e.target.value)}
                      />
                    </td>
                  </tr>
                </tbody>
              </Table>
            </Col>
            <Col lg={5}>
              <Table size="sm" bordered className="align-middle mb-0">
                <tbody>
                  <tr>
                    <td className="fw-semibold" style={{ width: "34%" }}>Date</td>
                    <td>
                      <Form.Control
                        size="sm"
                        type="date"
                        value={workOrder.signatureDate}
                        onChange={(e) => updateField("signatureDate", e.target.value)}
                      />
                    </td>
                  </tr>
                </tbody>
              </Table>
            </Col>
          </Row>

          <Row className="g-3 mt-2">
            <Col lg={7}>
              <div className="border position-relative" style={{ minHeight: 390 }}>
                <div
                  className="position-absolute top-0 start-50 translate-middle-x px-2 bg-white fw-semibold"
                  style={{ marginTop: "-12px" }}
                >
                  Front
                </div>
                <div
                  className="position-absolute bottom-0 start-50 translate-middle-x px-2 bg-white fw-semibold"
                  style={{ marginBottom: "-12px" }}
                >
                  Back
                </div>
                <div
                  className="position-absolute top-50 start-0 translate-middle-y border px-3 py-2 fw-semibold bg-white"
                  style={{ marginLeft: "-2px" }}
                >
                  Left
                </div>
                <div
                  className="position-absolute top-50 end-0 translate-middle-y border px-3 py-2 fw-semibold bg-white"
                  style={{ marginRight: "-2px" }}
                >
                  Right
                </div>
              </div>
            </Col>

            <Col lg={5}>
              <Table size="sm" bordered className="align-middle mb-2">
                <tbody>
                  {dspRows.map((dspNumber, index) => (
                    <tr key={`dsp-${dspNumber}`}>
                      <td className="fw-semibold" style={{ width: "36%" }}>
                        DSP#{dspNumber}
                      </td>
                      <td>
                        <Form.Control
                          size="sm"
                          value={toDisplay(workOrder.downspoutAssignments[index])}
                          onChange={(event) =>
                            updateDownspoutAssignment(index, event.target.value)
                          }
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>

              <div className="border p-2" style={{ minHeight: 180 }}>
                <p className="fw-semibold mb-2">Extra Notes</p>
                <Form.Control
                  as="textarea"
                  rows={6}
                  value={workOrder.notes}
                  onChange={(e) => updateField("notes", e.target.value)}
                  placeholder="Installation notes, special instructions..."
                />
              </div>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      <div className="d-flex gap-2 mb-4">
        <Button variant="success" onClick={saveWorkOrder}>
          Save Work Order
        </Button>
        <Button variant="outline-secondary" onClick={() => window.print()}>
          Print Work Order
        </Button>
      </div>
    </Container>
  );
}
