import type { Credential, ToolkitConfiguration } from "./schemas.js";
import type { OperationId } from "./types.js";

interface AccountPayload {
  readonly fullName?: string | undefined;
  readonly password: string;
  readonly username: string;
}

interface JoinPayload {
  readonly currentDomainCredential?: Credential | undefined;
  readonly destinationCredential: Credential;
  readonly name: string;
  readonly renamed: boolean;
  readonly targetKind: "domain" | "workgroup";
}

function encodePayload(payload: object): string {
  const serialized = JSON.stringify(payload);
  if (serialized === undefined) {
    throw new Error("Não foi possível serializar a operação.");
  }

  const bytes = new TextEncoder().encode(serialized);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCodePoint(byte);
  }
  return btoa(binary);
}

function wrapScript(payload: object, body: string): string {
  return `$ErrorActionPreference = 'Stop'
$payloadJson = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${encodePayload(payload)}'))
$payload = $payloadJson | ConvertFrom-Json
function New-ToolkitCredential($credential) {
  $securePassword = ConvertTo-SecureString -String ([string]$credential.password) -AsPlainText -Force
  return [PSCredential]::new([string]$credential.username, $securePassword)
}
try {
${body}
} catch {
  [Console]::Error.WriteLine('A operação administrativa falhou.')
  exit 1
}`;
}

function accountScript(
  command: "New-LocalUser" | "Set-LocalUser",
  payload: AccountPayload,
): string {
  const fullName = payload.fullName === undefined ? "" : " -FullName ([string]$payload.fullName)";
  const operation =
    command === "New-LocalUser"
      ? `New-LocalUser -Name ([string]$payload.username) -Password $password${fullName} -ErrorAction Stop`
      : "Set-LocalUser -Name ([string]$payload.username) -Password $password -ErrorAction Stop";

  return wrapScript(
    payload,
    `  $password = ConvertTo-SecureString -String ([string]$payload.password) -AsPlainText -Force\n  ${operation}`,
  );
}

function renameScript(name: string, currentDomainCredential?: Credential): string {
  const payload = { currentDomainCredential, name };
  const credentials =
    currentDomainCredential === undefined
      ? ""
      : " -DomainCredential (New-ToolkitCredential $payload.currentDomainCredential)";
  return wrapScript(
    payload,
    `  Rename-Computer -NewName ([string]$payload.name)${credentials} -Force -ErrorAction Stop`,
  );
}

function joinScript(payload: JoinPayload): string {
  const destination =
    "  $destinationCredential = New-ToolkitCredential $payload.destinationCredential";
  if (payload.targetKind === "workgroup") {
    return wrapScript(
      payload,
      `${destination}\n  Add-Computer -WorkgroupName ([string]$payload.name) -Credential $destinationCredential -Force -ErrorAction Stop`,
    );
  }

  const current =
    payload.currentDomainCredential === undefined
      ? ""
      : "\n  $parameters['UnjoinDomainCredential'] = New-ToolkitCredential $payload.currentDomainCredential";
  const joinedWithNewName = payload.renamed ? "\n  $parameters['Options'] = 'JoinWithNewName'" : "";
  return wrapScript(
    payload,
    `${destination}\n  $parameters = @{ DomainName = [string]$payload.name; Credential = $destinationCredential; Force = $true; ErrorAction = 'Stop' }${current}${joinedWithNewName}\n  Add-Computer @parameters`,
  );
}

/** Cria o script de uma operação sem colocar segredos em argumentos de processo. */
export function createOperationScript(
  operation: OperationId,
  configuration: ToolkitConfiguration,
): string {
  switch (operation) {
    case "create-standard-user":
      return accountScript("New-LocalUser", {
        fullName: configuration.standardUser.fullName,
        password: configuration.standardUser.password ?? "",
        username: configuration.standardUser.username ?? "",
      });
    case "set-local-password":
      return accountScript("Set-LocalUser", {
        password: configuration.localPassword.password ?? "",
        username: configuration.localPassword.username ?? "",
      });
    case "rename-computer":
      return renameScript(
        configuration.hostname.name ?? "",
        configuration.membership.currentDomainCredential,
      );
    case "change-membership":
      return joinScript({
        currentDomainCredential: configuration.membership.currentDomainCredential,
        destinationCredential: configuration.membership.destinationCredential ?? {
          password: "",
          username: "",
        },
        name: configuration.membership.target.name,
        renamed: configuration.hostname.enabled,
        targetKind: configuration.membership.target.kind,
      });
  }
}
