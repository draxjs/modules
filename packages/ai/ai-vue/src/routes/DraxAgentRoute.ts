
import DraxAgentPage from "../pages/DraxAgentPage.vue";
import DraxAgentExpressPage from "../pages/DraxAgentExpressPage.vue";


const DraxAgentRoute = [
  {
    name: 'DraxAgentPage',
    path: '/drax-agent',
    component: DraxAgentPage,
    meta: {
      auth: true,
      permission: 'agent:session',
    }
  },
  {
    name: 'DraxAgentExpressPage',
    path: '/drax-agent-express',
    component: DraxAgentExpressPage,
    meta: {
      auth: true,
      permission: 'agent:session',
    }
  },
]

export default DraxAgentRoute
export { DraxAgentRoute }
