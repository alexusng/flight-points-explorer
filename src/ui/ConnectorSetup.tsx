// The ChatGPT link is the one published at https://seats.aero/mcp.
const CHATGPT_PLUGIN = 'https://chatgpt.com/plugins/plugin_asdk_app_6abd7068ec308191b5acfff558a51e2c'
const CLAUDE_CONNECTORS = 'https://claude.ai/customize/connectors?modal=add-custom-connector'

export function ConnectorSetup() {
  return (
    <ul className="list-disc space-y-2 pl-5">
      <li>
        <strong>ChatGPT:</strong> <a href={CHATGPT_PLUGIN} target="_blank" rel="noreferrer">add the Seats.aero plugin</a>. Then select
        Seats.aero in each new chat before you send the prompt.
      </li>
      <li>
        <strong>Claude:</strong> <a href={CLAUDE_CONNECTORS} target="_blank" rel="noreferrer">add a custom connector</a> with the
        address <span className="font-mono break-all select-all">https://seats.aero/mcp</span>. The free plan allows one.
      </li>
      <li>If your ChatGPT plan does not let you add it, use Claude.</li>
    </ul>
  )
}
