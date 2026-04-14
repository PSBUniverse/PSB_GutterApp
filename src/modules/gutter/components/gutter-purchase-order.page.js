"use client";

import { useState, useEffect, use, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  Container,
  Row,
  Col,
  Card,
  Table,
  Button,
  Form,
} from "react-bootstrap";
import { calculateMaterials } from "@/modules/gutter/services/materialsCalculator";
import { toastError, toastSuccess } from "@/shared/utils/toast";

const toNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const toOptionalNumber = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const pickFirstNumberByKeys = (source, keys) => {
  const safeSource = source && typeof source === "object" ? source : {};

  for (const key of keys) {
    const value = toOptionalNumber(safeSource[key]);
    if (value !== null) return value;
  }

  return null;
};

const formatNumber = (value, fractionDigits = 2) => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return "0";
  return numeric.toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: fractionDigits,
  });
};

export default function PurchaseOrderPage({ params }) {
  const { id } = use(params);
  const [project, setProject] = useState(null);
  const [manualInputs, setManualInputs] = useState({
    zipScrewsQty: "0",
    sprayPaintQty: "0",
    boxScrewsQty: "0",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const response = await fetch(`/api/gutter/projects?projId=${encodeURIComponent(id)}`, {
        method: "GET",
        cache: "no-store",
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.error || payload?.message || "Unable to load purchase-order data");
      }

      const header = payload?.projectHeader || null;
      if (!header) {
        setProject(null);
        return;
      }

      const colorById = Object.fromEntries(
        (Array.isArray(payload?.colors) ? payload.colors : []).map((color) => [
          String(color.color_id),
          color.name,
        ])
      );

      const sections = (Array.isArray(payload?.projectSides) ? payload.projectSides : []).map((side) => {
        const gutterColor = colorById[String(side.gutter_color_id)] || "";
        const downspoutColor =
          colorById[String(side.downspout_color_id)] || gutterColor || "";

        return {
          sides: toNumber(side.segments),
          length: toNumber(side.length),
          height: toNumber(side.height),
          downspoutQty: toNumber(side.downspout_qty),
          gutterColor,
          downspoutColor,
        };
      });

      setProject({
        projId: header.proj_id,
        customer: header.customer,
        projectName: header.project_name,
        projectAddress: header.project_address,
        date: header.date,
        requestLink: header.request_link,
        materialSource: {
          gutterColor: String(header.gutter_color || "").trim() || null,
          downspoutColor: String(header.downspout_color || "").trim() || null,
          totalGutterFt: pickFirstNumberByKeys(header, [
            "total_gutter_ft",
            "total_gutter_lf",
            "gutter_total_ft",
          ]),
          totalDownspoutFt: pickFirstNumberByKeys(header, [
            "total_downspout_ft",
            "downspout_total_ft",
          ]),
          totalDownspoutQty: pickFirstNumberByKeys(header, [
            "total_downspout_qty",
            "downspout_total_qty",
          ]),
          rightEndCapsQty: pickFirstNumberByKeys(header, [
            "right_end_caps_qty",
            "right_endcaps_qty",
          ]),
          leftEndCapsQty: pickFirstNumberByKeys(header, [
            "left_end_caps_qty",
            "left_endcaps_qty",
          ]),
          sections,
        },
      });

      try {
        const purchaseOrderResponse = await fetch(
          `/api/gutter/purchase-order?projId=${encodeURIComponent(id)}`,
          {
            method: "GET",
            cache: "no-store",
          }
        );

        const purchaseOrderPayload = await purchaseOrderResponse.json().catch(() => ({}));
        const stored = purchaseOrderPayload?.purchaseOrder || null;

        if (purchaseOrderResponse.ok && stored) {
          setManualInputs({
            zipScrewsQty: String(toNumber(stored.zip_screws_qty)),
            sprayPaintQty: String(toNumber(stored.spray_paint_qty)),
            boxScrewsQty: String(toNumber(stored.box_screws_qty)),
          });
        }
      } catch (purchaseOrderLoadError) {
        console.error("Failed to load purchase-order mapping", purchaseOrderLoadError);
      }
    } catch (error) {
      console.error("Failed to load purchase-order data", error);
      toastError("Error loading purchase-order data.", "Purchase Order");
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

  const handleManualInputChange = (field, value) => {
    setManualInputs((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const materials = useMemo(() => {
    if (!project?.materialSource) return null;

    return calculateMaterials({
      ...project.materialSource,
      zipScrewsQty: manualInputs.zipScrewsQty,
      sprayPaintQty: manualInputs.sprayPaintQty,
      boxScrewsQty: manualInputs.boxScrewsQty,
    });
  }, [project, manualInputs]);

  const savePurchaseOrder = useCallback(async () => {
    if (!project?.projId || !materials) return;

    setSaving(true);
    try {
      const response = await fetch("/api/gutter/purchase-order", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        cache: "no-store",
        body: JSON.stringify({
          projId: project.projId,
          purchaseOrder: {
            k_style_gutter_color: materials.colors.kStyleGutterColor,
            downspout_color: materials.colors.downspoutColor,
            gutter_coil_total_ft: materials.gutterCoil.totalFt,
            gutter_coil_total_lbs: materials.gutterCoil.totalLbs,
            right_end_caps_qty: materials.endCaps.right.qty,
            left_end_caps_qty: materials.endCaps.left.qty,
            downpipe_qty: materials.downpipe.qty,
            one_piece_offset_qty: materials.onePieceOffset.qty,
            elbow_a_qty: materials.elbow.qty,
            spray_paint_qty: materials.sprayPaint.qty,
            zip_screws_qty: materials.zipScrews.qty,
            zip_screws_internal_qty: materials.internal.internalScrews,
            total_downspouts: materials.internal.totalDownspouts,
            total_endcaps: materials.internal.totalEndcaps,
            rectangular_outlets: materials.internal.rectangularOutlets,
            internal_screws: materials.internal.internalScrews,
            hidden_hangers_qty: materials.internal.hiddenHangers,
            box_screws_qty: materials.internal.boxScrews,
          },
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload?.error || payload?.message || "Unable to save purchase order");
      }

      toastSuccess("Purchase order saved.", "Purchase Order");
    } catch (error) {
      console.error("Failed to save purchase-order mapping", error);
      toastError(error?.message || "Unable to save purchase order.", "Purchase Order");
    } finally {
      setSaving(false);
    }
  }, [project, materials]);

  if (loading) return <Container className="py-4">Loading...</Container>;
  if (!project || !materials) return <Container className="py-4">Project not found.</Container>;

  return (
    <Container className="py-4" style={{ maxWidth: 900 }}>
      <div className="d-flex align-items-center mb-3">
        <Link href={`/gutter/${id}`} className="back-link me-3">
          <i className="bi bi-arrow-left" aria-hidden="true" /> Back to Project
        </Link>
        <div>
          <h2 className="mb-0">Purchase Order</h2>
          <p className="text-muted mb-0">{project.projectName || project.projId}</p>
        </div>
      </div>

      <Card className="mb-3">
        <Card.Header className="fw-bold">Project Information</Card.Header>
        <Card.Body>
          <Row className="g-2">
            <Col md={6}>
              <p className="small mb-1">
                <strong>Customer:</strong> {project.customer || "--"}
              </p>
              <p className="small mb-1">
                <strong>Project:</strong> {project.projectName || "--"}
              </p>
            </Col>
            <Col md={6}>
              <p className="small mb-1">
                <strong>Address:</strong> {project.projectAddress || "--"}
              </p>
              <p className="small mb-1">
                <strong>Date:</strong> {project.date || "--"}
              </p>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      <Card className="mb-3">
        <Card.Header className="fw-bold">Material Fields</Card.Header>
        <Card.Body>
          <Table size="sm" bordered>
            <thead>
              <tr>
                <th style={{ width: "50%" }}>Field</th>
                <th style={{ width: "22%" }}>Qty / Value</th>
                <th style={{ width: "28%" }}>Color / Note</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>K-Style Gutter Color:</td>
                <td>--</td>
                <td>{materials.colors.kStyleGutterColor}</td>
              </tr>
              <tr>
                <td>Downspout Color:</td>
                <td>--</td>
                <td>{materials.colors.downspoutColor}</td>
              </tr>
              <tr>
                <td>Gutter Coil 15&quot;</td>
                <td>{formatNumber(materials.gutterCoil.totalFt)} ft</td>
                <td>
                  {materials.gutterCoil.color} ({formatNumber(materials.gutterCoil.totalLbs, 3)} lbs)
                </td>
              </tr>
              <tr>
                <td>Right End Caps - 6&quot; K-Style</td>
                <td>{formatNumber(materials.endCaps.right.qty)}</td>
                <td>{materials.endCaps.right.color}</td>
              </tr>
              <tr>
                <td>Left End Caps - 6&quot; K-Style</td>
                <td>{formatNumber(materials.endCaps.left.qty)}</td>
                <td>{materials.endCaps.left.color}</td>
              </tr>
              <tr>
                <td>3&quot; x 4&quot; Downpipe 10&apos;ft</td>
                <td>{formatNumber(materials.downpipe.qty)}</td>
                <td>{materials.downpipe.color}</td>
              </tr>
              <tr>
                <td>3&quot; x 4&quot; - 6&quot; One Piece Offset</td>
                <td>{formatNumber(materials.onePieceOffset.qty)}</td>
                <td>{materials.onePieceOffset.color}</td>
              </tr>
              <tr>
                <td>3&quot; x 4&quot; -(A) Elbow</td>
                <td>{formatNumber(materials.elbow.qty)}</td>
                <td>{materials.elbow.color}</td>
              </tr>
              <tr>
                <td>Spray Paint for Touch up:</td>
                <td>
                  <Form.Control
                    size="sm"
                    type="number"
                    min="0"
                    step="1"
                    value={manualInputs.sprayPaintQty}
                    onChange={(event) =>
                      handleManualInputChange("sprayPaintQty", event.target.value)
                    }
                  />
                </td>
                <td>{materials.sprayPaint.color}</td>
              </tr>
              <tr>
                <td>#8 x 1/2&quot; Zip Screws</td>
                <td>
                  <Form.Control
                    size="sm"
                    type="number"
                    min="0"
                    step="1"
                    value={manualInputs.zipScrewsQty}
                    onChange={(event) =>
                      handleManualInputChange("zipScrewsQty", event.target.value)
                    }
                  />
                </td>
                <td>{materials.zipScrews.color}</td>
              </tr>
              <tr>
                <td>#8 x 1/2&quot; Zip Screws</td>
                <td>{formatNumber(materials.internal.internalScrews)}</td>
                <td>Internal Use Only</td>
              </tr>
            </tbody>
          </Table>
        </Card.Body>
      </Card>

      <Card className="mb-3">
        <Card.Header className="fw-bold text-danger">Internal Information (Do Not Print)</Card.Header>
        <Card.Body>
          <Table size="sm" bordered>
            <thead>
              <tr>
                <th style={{ width: "60%" }}>Field</th>
                <th style={{ width: "40%" }}>Value</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Total Downspouts</td>
                <td>{formatNumber(materials.internal.totalDownspouts)}</td>
              </tr>
              <tr>
                <td>Total Endcaps</td>
                <td>{formatNumber(materials.internal.totalEndcaps)}</td>
              </tr>
              <tr>
                <td>3&quot; x 4&quot; Rectangular Outlets</td>
                <td>{formatNumber(materials.internal.rectangularOutlets)}</td>
              </tr>
              <tr>
                <td>Qty of Screws (Internal Use Only)</td>
                <td>{formatNumber(materials.internal.internalScrews)}</td>
              </tr>
              <tr>
                <td>6&quot; Hidden Hangers</td>
                <td>{formatNumber(materials.internal.hiddenHangers)}</td>
              </tr>
              <tr>
                <td>Box of Metal to Metal Screws for Hangers</td>
                <td>
                  <Form.Control
                    size="sm"
                    type="number"
                    min="0"
                    step="1"
                    value={manualInputs.boxScrewsQty}
                    onChange={(event) =>
                      handleManualInputChange("boxScrewsQty", event.target.value)
                    }
                  />
                </td>
              </tr>
            </tbody>
          </Table>
        </Card.Body>
      </Card>

      <div className="d-flex gap-2 mb-4">
        <Button variant="success" onClick={savePurchaseOrder} disabled={saving}>
          {saving ? "Saving..." : "Save Purchase Order"}
        </Button>
        {project.requestLink ? (
          <Button
            variant="outline-primary"
            onClick={() => window.open(project.requestLink, "_blank", "noopener,noreferrer")}
          >
            Open Source Sheet
          </Button>
        ) : null}
      </div>
    </Container>
  );
}
