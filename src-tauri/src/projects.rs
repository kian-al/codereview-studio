use crate::sidecar::Fault;
use serde_json::Value;

#[derive(Default)]
pub struct Selection {
    pending: Option<std::sync::Arc<()>>,
    pub path: Option<String>,
    pub head: Option<String>,
}

const INVALID: Fault = Fault::new(-32602, "Invalid project selection");

impl Selection {
    pub fn begin(&mut self) -> std::sync::Arc<()> {
        let ticket = std::sync::Arc::new(());
        *self = Self { pending: Some(ticket.clone()), ..Self::default() };
        ticket
    }

    pub fn finish(&mut self, ticket: &std::sync::Arc<()>, path: Option<String>) -> Option<String> {
        if self.pending.as_ref().is_none_or(|active| !std::sync::Arc::ptr_eq(active, ticket)) {
            return None;
        }
        self.pending = None;
        self.path.clone_from(&path);
        path
    }

    pub fn authorize(&mut self, method: &str, params: &Value) -> Result<(), Fault> {
        let fields = params.as_object().ok_or(INVALID)?;
        let path = self.path.as_deref().ok_or(INVALID)?;
        if params["repoPath"] != path {
            return Err(INVALID);
        }
        match method {
            "projects.inspect" if fields.len() == 1 => self.head = None,
            "projects.register" if fields.len() == 3 => {
                let description = params["description"].as_str().ok_or(INVALID)?;
                if params["headSha"] != self.head.as_deref().ok_or(INVALID)?
                    || description.encode_utf16().count() > 256
                    || description.chars().any(char::is_control)
                {
                    return Err(INVALID);
                }
                *self = Self::default();
            }
            _ => return Err(INVALID),
        }
        Ok(())
    }
}

fn text(field: &Value, max: usize) -> bool {
    field.as_str().is_some_and(|s| s.encode_utf16().count() <= max && !s.chars().any(char::is_control))
}

fn branch(value: &Value) -> bool {
    value.as_str().is_some_and(|s| (1..=255).contains(&s.len())
        && !s.starts_with('-') && !s.ends_with('.') && !s.contains("..") && s != "HEAD"
        && s.split('/').all(|p| !p.is_empty() && !p.starts_with('.') && !p.ends_with(".lock"))
        && s.bytes().all(|b| b.is_ascii_alphanumeric() || b"._/-".contains(&b)))
}

fn project(value: &Value, preview: bool, summary: bool) -> bool {
    let Some(fields) = value.as_object() else { return false };
    if !text(&value["name"], 255) || value["name"] == ""
        || !value["headSha"].as_str().is_some_and(|sha|
            matches!(sha.len(), 40 | 64) && sha.bytes().all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase()))
    {
        return false;
    }
    if preview {
        return fields.len() == 2;
    }
    fields.len() == (if summary { 6 } else { 4 }) && text(&value["description"], 256)
        && project_id(&value["projectId"])
        && (!summary || (instructions(&value["instructions"]) && fields.contains_key("targetBranch")
            && (value["targetBranch"].is_null() || branch(&value["targetBranch"]))))
}

fn project_id(value: &Value) -> bool {
    value.as_str().is_some_and(|id| id.len() == 36
            && id.bytes().enumerate().all(|(i, b)| match i {
                8 | 13 | 18 | 23 => b == b'-',
                14 => b == b'7',
                19 => matches!(b, b'8' | b'9' | b'a' | b'b'),
                _ => b.is_ascii_hexdigit() && !b.is_ascii_uppercase(),
            }))
}

fn cursor(value: &Value) -> bool {
    value.as_str().is_some_and(|s| s.len() == 32
        && s.bytes().all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase()))
}

fn limits(value: &Value) -> bool {
    value.as_object().is_some_and(|o| o.len() == 2)
        && value["tokenBudget"].as_u64().is_some_and(|n| (1000..=200000).contains(&n))
        && value["maxConcurrency"].as_u64().is_some_and(|n| (1..=8).contains(&n))
}

fn instructions(value: &Value) -> bool {
    value.as_str().is_some_and(|s| s.encode_utf16().count() <= 2000
        && !s.chars().any(|c| c.is_control() && c != '\n'))
}

pub fn accepts(method: &str, value: &Value) -> bool {
    let Some(fields) = value.as_object() else { return false };
    match method {
        "workspace.bootstrap" => fields.iter().all(|(key, arg)| match key.as_str() {
            "cursor" => cursor(arg),
            "limit" => arg.as_u64().is_some_and(|n| (1..=100).contains(&n)),
            _ => false,
        }),
        "settings.update" => limits(value),
        "git.resolveBranch" | "projects.updateBranch" => fields.len() == 2 && project_id(&value["projectId"]) && branch(&value["branch"]),
        "git.inspect" => fields.len() == 1 && project_id(&value["projectId"]),
        "projects.updateInstructions" => fields.len() == 2 && project_id(&value["projectId"])
            && instructions(&value["instructions"]),
        _ => false,
    }
}

fn workspace(value: &Value) -> bool {
    let runtime = &value["runtime"];
    let git = &runtime["gitVersion"];
    value.as_object().is_some_and(|o| o.len() == 7 && o.contains_key("nextCursor"))
        && value["revision"].as_str().is_some_and(|s| s.parse::<i64>().is_ok_and(|n| n >= 0 && n.to_string() == s))
        && value["protocolVersion"] == "1.0"
        && runtime.as_object().is_some_and(|o| o.len() == 2 && o.contains_key("gitVersion"))
        && match runtime["gitAvailable"].as_bool() {
            Some(true) => git.as_str().is_some_and(|v| v.len() <= 64 && v.contains('.')
                && v.split('.').all(|part| !part.is_empty() && part.bytes().all(|b| b.is_ascii_digit()))),
            Some(false) => git.is_null(),
            None => false,
        }
        && value["consents"].as_array().is_some_and(Vec::is_empty)
        && limits(&value["settings"])
        && (value["nextCursor"].is_null() || cursor(&value["nextCursor"]))
        && value["summaries"].as_array().is_some_and(|rows| rows.len() <= 100 &&
            rows.iter().all(|row| project(row, false, true)))
}

pub fn validate(method: &str, value: &Value) -> bool {
    match method {
        "git.resolveBranch" | "projects.updateBranch" => value.as_object().is_some_and(|o| o.len() == 3)
            && project_id(&value["projectId"]) && branch(&value["branch"])
            && value["headSha"].as_str().is_some_and(|sha| matches!(sha.len(), 40 | 64)
                && sha.bytes().all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase())),
        "git.inspect" => value.as_object().is_some_and(|o| o.len() == 6 && o.contains_key("branch")
            && o.contains_key("targetBranch") && o.contains_key("targetSha"))
            && (value["targetBranch"].is_null() || branch(&value["targetBranch"]))
            && (value["targetSha"].is_null() || (!value["targetBranch"].is_null()
                && value["targetSha"].as_str().is_some_and(|sha| matches!(sha.len(), 40 | 64)
                    && sha.bytes().all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase()))))
            && project_id(&value["projectId"]) && value["changed"].is_boolean()
            && value["headSha"].as_str().is_some_and(|sha| matches!(sha.len(), 40 | 64)
                && sha.bytes().all(|b| b.is_ascii_hexdigit() && !b.is_ascii_uppercase()))
            && (value["branch"].is_null() || value["branch"].as_str().is_some_and(|s|
                (1..=255).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_alphanumeric() || b"._/-".contains(&b)))),
        "workspace.bootstrap" => workspace(value),
        "settings.update" | "projects.updateInstructions" => accepts(method, value),
        "projects.list" => value.as_object().is_some_and(|o| o.len() == 1)
            && value["projects"].as_array().is_some_and(|items|
                items.len() <= 100 && items.iter().all(|item| project(item, false, false))),
        "projects.inspect" => project(value, true, false),
        "projects.register" => project(value, false, false),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn inspect_only_accepts_ids_and_bounded_results() {
        let id = "0194ffae-91a2-7f12-a920-e0dc12056c4b";
        assert!(accepts("git.resolveBranch", &json!({"projectId":id,"branch":"feature/a"})));
        assert!(!accepts("git.resolveBranch", &json!({"projectId":id,"branch":"main","path":"."})));
        assert!(accepts("projects.updateBranch", &json!({"projectId":id,"branch":"feature/a"})));
        for bad in ["../main", "-b", "a//b", "HEAD", "x.lock", "a:b"] {
            assert!(!accepts("projects.updateBranch", &json!({"projectId":id,"branch":bad})));
        }
        assert!(accepts("git.inspect", &json!({"projectId":id})));
        assert!(!accepts("git.inspect", &json!({"projectId":id,"path":"."})));
        let mut data = json!({"projectId":id,"headSha":"a".repeat(40),"branch":null,"changed":false,"targetBranch":null,"targetSha":null});
        assert!(validate("git.inspect", &data));
        data["targetSha"] = json!("a".repeat(40));
        assert!(!validate("git.inspect", &data));
        data["targetBranch"] = json!("review/base");
        assert!(validate("git.inspect", &data));
        data["branch"] = json!("https://example.invalid");
        assert!(!validate("git.inspect", &data));
    }

    #[test]
    fn workspace_limits_and_unexpected_fields_fail_closed() {
        let mut data = json!({"revision":"0","protocolVersion":"1.0","consents":[], "summaries":[],
            "runtime":{"gitAvailable":true,"gitVersion":"2.55.0"},
            "settings":{"tokenBudget":120000,"maxConcurrency":3},"nextCursor":null});
        assert!(validate("workspace.bootstrap", &data));
        data["runtime"]["path"] = json!("unexpected");
        assert!(!validate("workspace.bootstrap", &data));
        assert!(accepts("workspace.bootstrap", &json!({"limit":1})));
        assert!(!accepts("workspace.bootstrap", &json!({"limit":101})));
        assert!(!accepts("workspace.bootstrap", &json!({"cursor":"abc"})));
        assert!(!accepts("settings.update", &json!({"tokenBudget":999,"maxConcurrency":1})));
        assert!(!accepts("settings.update", &json!({"tokenBudget":1000,"maxConcurrency":9})));
        assert!(!accepts("projects.updateInstructions", &json!({"projectId":"bad","instructions":""})));
    }


    #[test]
    fn discard_and_replacement_invalidate_pending_picker_callbacks() {
        let mut grant = Selection::default();
        let cancelled = grant.begin();
        grant = Selection::default();
        assert_eq!(grant.finish(&cancelled, Some("old".into())), None);
        let replaced = grant.begin();
        let latest = grant.begin();
        assert_eq!(grant.finish(&replaced, Some("old".into())), None);
        assert!(grant.path.is_none());
        assert_eq!(grant.finish(&latest, Some("new".into())).as_deref(), Some("new"));
        assert_eq!(grant.path.as_deref(), Some("new"));
    }

    #[test]
    fn registration_requires_picker_and_inspected_head_and_consumes_grant() {
        let mut grant = Selection::default();
        let args = json!({"repoPath":"selected","headSha":"expected","description":""});
        assert!(grant.authorize("projects.register", &args).is_err());
        grant.path = Some("selected".into());
        assert!(grant.authorize("projects.inspect", &json!({"repoPath":"other"})).is_err());
        assert!(grant.authorize("projects.register", &args).is_err());
        grant.head = Some("stale".into());
        assert!(grant.authorize("projects.register", &args).is_err());
        grant.head = Some("expected".into());
        grant.authorize("projects.register", &args).unwrap();
        assert!(grant.authorize("projects.register", &args).is_err());
    }

    #[test]
    fn rejects_unexpected_response_fields() {
        let mut item = json!({"projectId":"0194ffae-91a2-7f12-a920-e0dc12056c4b",
            "name":"project", "description":"test", "headSha":"a".repeat(40)});
        assert!(validate("projects.list", &json!({"projects":[item]})));
        item["extra"] = json!(true);
        assert!(!validate("projects.register", &item));
        assert!(!validate("projects.list", &json!({"projects":[item]})));
    }
}
