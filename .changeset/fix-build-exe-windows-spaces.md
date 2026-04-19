---
"@dustinbyrne/kb": patch
---

Fix standalone executable builds on Windows when the workspace path contains spaces, and make the built kb binary reuse the existing pi agent auth/model configuration by default.