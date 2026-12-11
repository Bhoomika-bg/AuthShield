from collections import deque

class RiskScorer:
    def score(self, tool):
        score = 0
        scopes = tool.get("oauth_scopes", [])
        for scope in scopes:
            normalized = scope.lower()
            if normalized in {"admin", "full_access"}:
                score += 25
            elif normalized in {"write", "delete"}:
                score += 15
            elif normalized in {"read", "send"}:
                score += 5

        connected_systems = tool.get("connected_systems", [])
        for system in connected_systems:
            if system in {"AWS", "GitHub", "MongoDB", "Google Workspace"}:
                score += 10
            else:
                score += 5

        score = min(score, 100)
        label = self._risk_label(score)
        return score, label

    def _risk_label(self, score):
        if score >= 80:
            return "Critical"
        if score >= 60:
            return "High"
        if score >= 40:
            return "Medium"
        return "Low"


class BreachSimulator:
    VECTOR_POLICIES = {
        "oauth_redirect": {
            "minimum_sensitivity": "High",
            "maximum_distance": 2,
            "systems": None,
            "time_per_hop": 20,
            "response": "Invalidate affected OAuth grants",
        },
        "scope_elevation": {
            "minimum_sensitivity": "Critical",
            "maximum_distance": 2,
            "systems": None,
            "time_per_hop": 15,
            "response": "Review and reduce excessive OAuth scopes",
        },
        "refresh_token_reuse": {
            "minimum_sensitivity": "Medium",
            "maximum_distance": 4,
            "systems": None,
            "time_per_hop": 20,
            "response": "Revoke refresh tokens and require reauthentication",
        },
        "supply_chain_injection": {
            "minimum_sensitivity": "High",
            "maximum_distance": 4,
            "systems": {"AWS", "GitHub", "Vercel"},
            "time_per_hop": 30,
            "response": "Isolate affected integrations and verify dependency integrity",
        },
    }

    def simulate(
        self,
        tools,
        connections,
        trigger_tool_id,
        attack_vector="refresh_token_reuse",
    ):
        policy = self.VECTOR_POLICIES[attack_vector]
        tool_ids = {tool["tool_id"] for tool in tools}
        system_ids = {edge["target"] for edge in connections}
        sensitivity_rank = {"Low": 0, "Medium": 1, "High": 2, "Critical": 3}
        minimum_rank = sensitivity_rank[policy["minimum_sensitivity"]]
        allowed_systems = policy["systems"]
        adjacency = self._build_adjacency(
            connections,
            minimum_rank,
            sensitivity_rank,
            allowed_systems,
            trigger_tool_id,
        )
        visited = set()
        queue = deque([(trigger_tool_id, 0)])
        visited.add(trigger_tool_id)
        propagation_path = []
        affected_systems = set()
        distances = {trigger_tool_id: 0}

        while queue:
            node, distance = queue.popleft()
            if node in tool_ids:
                propagation_path.append(node)
            elif node in system_ids:
                affected_systems.add(node)

            for neighbor in adjacency.get(node, []):
                if neighbor in visited or distance >= policy["maximum_distance"]:
                    continue
                visited.add(neighbor)
                distances[neighbor] = distance + 1
                queue.append((neighbor, distance + 1))

        affected_tools = [tool_id for tool_id in propagation_path if tool_id in tool_ids]
        time_to_compromise = max(distances.values(), default=0) * policy["time_per_hop"]
        recommended_actions = self._build_recommendations(affected_systems, attack_vector)

        return {
            "propagation_path": propagation_path,
            "blast_radius": len(affected_tools),
            "affected_systems": sorted(affected_systems),
            "time_to_compromise_minutes": time_to_compromise,
            "recommended_actions": recommended_actions,
            "attack_vector": attack_vector,
        }

    def _build_adjacency(
        self,
        connections,
        minimum_sensitivity,
        sensitivity_rank,
        allowed_systems,
        trigger_tool_id,
    ):
        adjacency = {}
        for edge in connections:
            source = edge["source"]
            target = edge["target"]
            if allowed_systems is not None and target not in allowed_systems:
                continue
            edge_rank = sensitivity_rank.get(edge.get("sensitivity", "Low"), 0)
            if source != trigger_tool_id and edge_rank < minimum_sensitivity:
                continue
            adjacency.setdefault(source, []).append(target)
            adjacency.setdefault(target, []).append(source)
        return adjacency

    def _build_recommendations(self, affected_systems, attack_vector):
        actions = [self.VECTOR_POLICIES[attack_vector]["response"]]
        if "AWS" in affected_systems:
            actions.append("Immediately rotate AWS keys")
        if "GitHub" in affected_systems:
            actions.append("Revoke GitHub tokens")
        if "Google Workspace" in affected_systems:
            actions.append("Reset Google OAuth for all employees")
        actions.append("Enable MFA on all connected systems")
        actions.append("Run full permission audit")
        return actions
