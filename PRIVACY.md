# BruhWTHDidYouWrite 1.2 privacy notice

## Local proofreading

BruhWTHDidYouWrite injects review code into the active page on the configured shortcut. Select only text you want checked. German and English proofreading runs on demand. A short-lived Linux helper loads local models and available Hunspell dictionaries. No remote fallback is used. The local installer downloads software and weights. Checking locally requires no provider account or remote inference. Local word lists and dictionary processing run on demand in Firefox.

## Optional cloud processing

Connect selects a provider for Rewrite. Proofread is the local default. If Rewrite is saved as your shortcut mode with a cloud provider active, pressing the shortcut immediately sends the selection to that provider. This also applies to an existing saved Rewrite setting after updating. Popup mode switches affect just the current selection. Firefox may ask for permission to use authentication information. Key verification requests the provider's model list without a writing sample. The helper uses HTTPS directly to the selected service, without a BruhWTHDidYouWrite server. It sends the provider credential in a request header. Providers see connection metadata such as your IP address and account.

Choosing Rewrite with a cloud provider sends the entire selected text, including selected names, links, code and protected words, along with language choices, mode and rewrite style when used. Text is not automatically redacted. There is no separate per-check confirmation. While in Rewrite, changing the provider, language or style in the popup can send another request and incur API charges. Custom instructions and dictionary entries outside the selection stay local.

BruhWTHDidYouWrite does not send the surrounding page, browsing history, site URL, full dictionary, custom instructions or clipboard contents to the provider. A URL or other information inside selected text is still transmitted. There is no tracking, analytics or automatic switch to a different AI if a check fails. Any remaining local rule suggestions are labeled as a partial check.

## Providers and transfers

Review the applicable account terms before connecting. Retention, permitted use, international processing and transfer safeguards depend on your provider, region and contract. Processing outside the EEA is possible. BruhWTHDidYouWrite does not guarantee EU-only processing, zero retention or GDPR compliance for a particular use.

- [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data). BruhWTHDidYouWrite requests store=false. Provider abuse monitoring can still apply.
- [Anthropic commercial data retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data).
- [DeepSeek Open Platform terms](https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html).
- [Google Gemini API terms](https://ai.google.dev/gemini-api/terms). Professional or business use only. Age and regional restrictions apply. Only use paid services for API clients offered in the EEA, UK or Switzerland.

Avoid sensitive or confidential selections. For work or third-party personal data, verify authorization, legal basis, applicable processing agreements and transfer safeguards first. Use Local AI when unsure.

## Storage and deletion

The key is briefly present in Firefox during setup and in the native helper during requests. Persistent keys are stored via Linux Secret Service under a random profile identifier. No key is included in BruhWTHDidYouWrite backups or logs. Other software running as your user may have access to an unlocked keyring. Clipboard managers, system swap and third-party password managers are outside BruhWTHDidYouWrite's control.

Firefox keeps connection metadata, model preferences, dictionary and instructions locally. BruhWTHDidYouWrite keeps review text in memory while the popup is open. It does not create a text history. Copy writes to the clipboard. The website may save text you apply. Personal dictionary entries and settings exports can contain personal data.

Select Local AI and choose Use provider to use local Qwen for Rewrite. Close open reviews when switching defaults. Disconnect removes that provider's key and connection for this profile. Disconnect all keys before uninstalling or deleting the Firefox profile. If necessary, remove the BruhWTHDidYouWrite entries using the desktop keyring manager. Revoke a compromised key at the provider. Cancellation and deletion cannot retract a completed transmission. Contact the selected provider for requests about data it has received.
