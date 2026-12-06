import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.persona.pessoal', // não pode mudar: para o Android, outro nome é outro app (e os dados ficam no antigo)
  appName: 'Persona',
  webDir: 'dist/celular/browser',
};

export default config;
