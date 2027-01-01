import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {defineComponent, h} from 'vue'
import {flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import DraxAgentButton from '../src/components/DraxAgentButton.vue'
import DraxAgent from '../src/components/DraxAgent.vue'
import DraxAgentExpress from '../src/components/DraxAgentExpress.vue'

const mocks = vi.hoisted(() => ({
  permissions: [] as string[],
  listAgents: vi.fn(),
  startSession: vi.fn(),
  sendMessage: vi.fn(),
}))

vi.mock('@drax/identity-vue', () => ({
  useAuth: () => ({hasPermission: (permission: string) => mocks.permissions.includes(permission)}),
}))
vi.mock('@drax/ai-front', () => ({
  AgentProvider: {instance: {listAgents: mocks.listAgents, startSession: mocks.startSession, sendMessage: mocks.sendMessage}},
  TTSProvider: {instance: {availableProviders: async () => ({providers: []})}},
  TTSVoiceProvider: {instance: {find: async () => []}},
}))
vi.mock('vue-router', () => ({useRouter: () => ({push: vi.fn()})}))

const passthrough = defineComponent({
  setup(_, {slots, attrs}) { return () => h('div', attrs, slots.default?.()) },
})
const button = defineComponent({
  inheritAttrs: false,
  setup(_, {slots, attrs}) { return () => h('button', attrs, slots.default?.()) },
})
const global = {
  stubs: {
    VManagerBot: true, VBtn: button, VIcon: true, VCombobox: passthrough, VMenu: passthrough, VTooltip: passthrough,
    VList: passthrough, VListSubheader: passthrough, VListItem: passthrough, VListItemTitle: passthrough,
    VListItemSubtitle: passthrough, VAlert: passthrough, VTextarea: true, VCard: passthrough, VCardText: passthrough,
    VToolbar: passthrough, VToolbarTitle: passthrough, VSpacer: true,
    VBtnToggle: defineComponent({name: 'VBtnToggle', emits: ['update:modelValue'], setup: () => () => h('div')}),
  },
}

const wrappers: VueWrapper[] = []
function render(props = {}) {
  const wrapper = mount(DraxAgentButton, {props, global})
  wrappers.push(wrapper)
  return wrapper
}

async function open(wrapper: VueWrapper, title = 'Asistente') {
  await wrapper.get(`button[aria-label="${title}"]`).trigger('click')
  await flushPromises()
}

beforeEach(() => {
  mocks.permissions = ['agent:session']
  mocks.listAgents.mockResolvedValue({agents: [{identifier: 'default', description: ''}, {identifier: 'sales', description: 'Ventas'}]})
  mocks.sendMessage.mockResolvedValue({agentIdentifier: 'sales', sessionId: 'session-1', message: 'Listo'})
})
afterEach(() => wrappers.splice(0).forEach((wrapper) => wrapper.unmount()))

describe('DraxAgentButton', () => {
  it('requires the configured permission', () => {
    mocks.permissions = []
    expect(render().find('button').exists()).toBe(false)
    expect(render({permission: false}).find('button').exists()).toBe(true)
    mocks.permissions = ['sales:chat']
    expect(render({permission: 'sales:chat'}).find('button').exists()).toBe(true)
  })

  it('does not request agents until it is opened', async () => {
    const wrapper = render()
    await flushPromises()
    expect(mocks.listAgents).not.toHaveBeenCalled()
    await open(wrapper)
    expect(mocks.listAgents).toHaveBeenCalledTimes(1)
  })

  it('forwards the agent and its texts', async () => {
    const wrapper = render({title: 'Ventas', welcomeMessage: 'Hola, soy Ventas', initialAgentIdentifier: 'sales', allowManualSelection: false})
    await open(wrapper, 'Ventas')
    expect(wrapper.text()).toContain('Hola, soy Ventas')
    expect(wrapper.find('.chatbot-task__agent-select').exists()).toBe(false)
  })

  it('keeps the conversation when switching views and minimizing', async () => {
    const wrapper = render({initialAgentIdentifier: 'sales'})
    await open(wrapper)
    const state = (wrapper.getComponent(DraxAgent).vm.$ as any).setupState
    state.input = 'Hola'
    await state.sendMessage()
    await flushPromises()
    expect(mocks.sendMessage).toHaveBeenLastCalledWith('Hola', undefined, 'sales', undefined)

    const toggle = wrapper.getComponent({name: 'VBtnToggle'})
    toggle.vm.$emit('update:modelValue', 'express')
    await flushPromises()
    expect(wrapper.getComponent(DraxAgentExpress).text()).toContain('Listo')

    await wrapper.get('button[aria-label="Minimizar asistente"]').trigger('click')
    await wrapper.get('button[aria-label="Restaurar asistente"]').trigger('click')
    wrapper.getComponent({name: 'VBtnToggle'}).vm.$emit('update:modelValue', 'agent')
    await flushPromises()
    const restored = wrapper.getComponent(DraxAgent)
    expect(restored.text()).toContain('Hola')
    expect(restored.text()).toContain('Listo')
    const restoredState = (restored.vm.$ as any).setupState
    restoredState.input = 'Sigo'
    await restoredState.sendMessage()
    expect(mocks.sendMessage).toHaveBeenLastCalledWith('Sigo', 'session-1', 'sales', undefined)
    expect(mocks.listAgents).toHaveBeenCalledTimes(1)
  })
})
