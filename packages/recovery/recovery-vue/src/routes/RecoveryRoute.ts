import RecoveryPage from "../pages/RecoveryPage.vue";

const RecoveryRoute = [
  {
    name: "RecoveryPage",
    path: "/recovery",
    component: RecoveryPage,
    meta: {
      auth: true,
      permission: 'recovery:manage',
    }
  },
];

export default RecoveryRoute;
export {RecoveryRoute};
