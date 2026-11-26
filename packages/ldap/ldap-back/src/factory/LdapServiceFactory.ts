import LdapService from '../services/LdapService.js';

const service = new LdapService();

export default function LdapServiceFactory(): LdapService {
    return service;
}
