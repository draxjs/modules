

echo "Inicializando dependencias share..."
npm run prepublish --workspace @drax/common-share
npm run prepublish --workspace @drax/crud-share
npm run prepublish --workspace @drax/identity-share
npm run prepublish --workspace @drax/ldap-share
npm run prepublish --workspace @drax/i18n-share
npm run prepublish --workspace @drax/settings-share
npm run prepublish --workspace @drax/audit-share
npm run prepublish --workspace @drax/dashboard-share
npm run prepublish --workspace @drax/dynamic-share
echo "Dependencias share inicializadas."

echo "Inicializando dependencias back..."
npm run prepublish --workspace @drax/common-back
npm run prepublish --workspace @drax/email-back
npm run prepublish --workspace @drax/crud-back
npm run prepublish --workspace @drax/dashboard-back
npm run prepublish --workspace @drax/identity-back
npm run prepublish --workspace @drax/ldap-back
npm run prepublish --workspace @drax/media-back
npm run prepublish --workspace @drax/settings-back
npm run prepublish --workspace @drax/ai-back
npm run prepublish --workspace @drax/dynamic-back
npm run prepublish --workspace @drax/audit-back
npm run prepublish --workspace @drax/recovery-back
echo "Dependencias back inicializadas."