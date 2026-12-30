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
        if !self.pending.as_ref().is_some_and(|active| std::sync::Arc::ptr_eq(active, ticket)) {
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

fn project(value: &Value, preview: bool) -> bool {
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
    fields.len() == 4 && text(&value["description"], 256)
        && value["projectId"].as_str().is_some_and(|id| id.len() == 36
            && id.bytes().enumerate().all(|(i, b)| match i {
                8 | 13 | 18 | 23 => b == b'-',
                14 => b == b'7',
                19 => matches!(b, b'8' | b'9' | b'a' | b'b'),
                _ => b.is_ascii_hexdigit() && !b.is_ascii_uppercase(),
            }))
}

pub fn validate(method: &str, value: &Value) -> bool {
    match method {
        "projects.list" => value.as_object().is_some_and(|o| o.len() == 1)
            && value["projects"].as_array().is_some_and(|items|
                items.len() <= 100 && items.iter().all(|item| project(item, false))),
        "projects.inspect" => project(value, true),
        "projects.register" => project(value, false),
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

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
