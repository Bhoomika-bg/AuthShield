from typing import Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from mock_data import DASHBOARD_STATS, TOOLS, CONNECTIONS, ALERTS
from security_engine import BreachSimulator, RiskScorer

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

scorer = RiskScorer()
simulator = BreachSimulator()

# In-memory alert state (in production, this would be a database)
alert_states = {alert["alert_id"]: {"is_resolved": alert.get("is_resolved", False)} for alert in ALERTS}
revoked_tool_ids: set[str] = set()

RISK_COLORS = {
    "Critical": "#ff3366",
    "High": "#ffaa00",
    "Medium": "#00d4ff",
    "Low": "#00ff88",
}


def get_dashboard_stats():
    """Calculate dashboard stats based on current alert states."""
    stats = DASHBOARD_STATS.copy()
    
    # Count resolved and unresolved by severity
    resolved_count = 0
    unresolved_by_severity = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
    
    for alert in ALERTS:
        is_resolved = alert_states.get(alert["alert_id"], {}).get("is_resolved", alert.get("is_resolved", False))
        severity = alert.get("severity", "Low")
        
        if is_resolved:
            resolved_count += 1
        else:
            if severity in unresolved_by_severity:
                unresolved_by_severity[severity] += 1
    
    stats["resolved"] = resolved_count
    stats["unresolved_by_severity"] = unresolved_by_severity
    stats["active_alerts"] = sum(unresolved_by_severity.values())
    
    return stats


class SimulateRequest(BaseModel):
    trigger_tool_id: str
    attack_vector: Literal[
        "oauth_redirect",
        "scope_elevation",
        "refresh_token_reuse",
        "supply_chain_injection",
    ] = "refresh_token_reuse"


@app.get("/api/dashboard")
def get_dashboard():
    return get_dashboard_stats()


@app.post("/api/demo/reset")
def reset_demo():
    alert_states.clear()
    alert_states.update(
        {
            alert["alert_id"]: {"is_resolved": alert.get("is_resolved", False)}
            for alert in ALERTS
        }
    )
    revoked_tool_ids.clear()
    return get_dashboard_stats()


@app.get("/api/tools")
def get_tools():
    tools_with_scores = []
    for tool in TOOLS:
        risk_score, risk_label = scorer.score(tool)
        updated_tool = tool.copy()
        updated_tool["risk_score"] = risk_score
        updated_tool["risk_label"] = risk_label
        updated_tool["is_revoked"] = tool["tool_id"] in revoked_tool_ids
        tools_with_scores.append(updated_tool)
    return tools_with_scores


@app.post("/api/tools/{tool_id}/revoke")
def revoke_tool(tool_id: str):
    tool = next((item for item in TOOLS if item["tool_id"] == tool_id), None)
    if not tool:
        raise HTTPException(status_code=404, detail="Tool not found")

    revoked_tool_ids.add(tool_id)
    resolved_alert_ids = []
    for alert in ALERTS:
        if alert.get("tool_name", "").casefold() == tool["name"].casefold():
            alert_states[alert["alert_id"]] = {"is_resolved": True}
            resolved_alert_ids.append(alert["alert_id"])

    return {
        "tool_id": tool_id,
        "is_revoked": True,
        "resolved_alert_ids": resolved_alert_ids,
        "dashboard": get_dashboard_stats(),
    }


@app.get("/api/graph")
def get_graph():
    nodes = []
    for tool in TOOLS:
        risk_score, risk_label = scorer.score(tool)
        nodes.append(
            {
                "id": tool["tool_id"],
                "name": tool["name"],
                "risk_score": risk_score,
                "risk_label": risk_label,
                "category": tool["category"],
                "val": max(risk_score / 10, 1),
                "color": RISK_COLORS.get(risk_label, "#cccccc"),
            }
        )
    links = [
        {"source": edge["source"], "target": edge["target"], "sensitivity": edge["sensitivity"]}
        for edge in CONNECTIONS
    ]
    return {"nodes": nodes, "links": links}


@app.get("/api/alerts")
def get_alerts(severity: str | None = Query(None, description="Optional severity filter")):
    if not severity:
        # Return alerts with current resolved state
        return [
            {**alert, "is_resolved": alert_states.get(alert["alert_id"], {}).get("is_resolved", alert.get("is_resolved", False))}
            for alert in ALERTS
        ]
    return [
        {**alert, "is_resolved": alert_states.get(alert["alert_id"], {}).get("is_resolved", alert.get("is_resolved", False))}
        for alert in ALERTS if alert.get("severity") == severity
    ]


@app.post("/api/alerts/{alert_id}/resolve")
def resolve_alert(alert_id: str):
    """Resolve an alert and update dashboard stats."""
    # Find the alert
    alert = None
    for a in ALERTS:
        if a["alert_id"] == alert_id:
            alert = a
            break
    
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    
    # Update the alert state
    alert_states[alert_id] = {"is_resolved": True}
    
    # Return updated dashboard stats
    return get_dashboard_stats()


@app.post("/api/simulate")
def simulate_breach(request: SimulateRequest):
    trigger_tool_id = request.trigger_tool_id
    if not any(tool["tool_id"] == trigger_tool_id for tool in TOOLS):
        raise HTTPException(status_code=404, detail="Trigger tool not found")
    result = simulator.simulate(TOOLS, CONNECTIONS, trigger_tool_id, request.attack_vector)
    return result


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
