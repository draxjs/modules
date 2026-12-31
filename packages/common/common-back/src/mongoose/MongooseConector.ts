import mongoose from 'mongoose'
import type {ConnectOptions} from 'mongoose'

class MongooseConector{
    private options: ConnectOptions;
    private reconnectionTime: number;
    private mongoUri: string;
    private reconnectTimer?: NodeJS.Timeout;
    private closed: boolean = false;


    constructor(mongoUri:string, options: ConnectOptions = {}, reconnectionTime:number= 5000) {
        this.setMongoUri(mongoUri)
        this.setOptions(options)
        this.setReconnectionTime(reconnectionTime)
        this.handleOpen()
        this.handleError()
        this.handleDisconnected()
    }

    get getOptions(): ConnectOptions {
        return this.options
    }

    setOptions(options: ConnectOptions) {
        this.options = options
    }

    get getReconnectionTime(): number {
        return this.reconnectionTime > 0 ? this.reconnectionTime : 5000
    }

    setReconnectionTime(reconnectionTime: number) {
        //Validate is a number and greater than 0
        if (typeof reconnectionTime === 'number' && reconnectionTime > 0) {
            this.reconnectionTime = reconnectionTime;
        } else {
            throw new Error("MongooseConector: reconnectionTime must be a number and greater than 0");
        }
    }

    get getMongoUri(){
        return this.mongoUri
    }

    setMongoUri(mongoUri: string) {
        try {

            // Validaciones básicas
            if (!mongoUri.startsWith('mongodb://') && !mongoUri.startsWith('mongodb+srv://')) {
                throw new Error("MongooseConector: URI must start with 'mongodb://' or 'mongodb+srv://'");
            }

            this.mongoUri = mongoUri;
        } catch (error) {
            throw new Error(`MongooseConector: Invalid MongoDB URI - ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }

    get hasMongoUri(){
        return !!this.mongoUri
    }

    handleOpen(){
        mongoose.connection.on('open', (event) => {
            console.info('MongooseConector: mongoose connection event open.')
        })
    }

    handleError(){
        mongoose.connection.on('error', (event) => {
            console.warn('MongooseConector: mongoose connection error.',event)
            this.scheduleReconnect()
        })
    }

    handleDisconnected(){
        mongoose.connection.on('disconnected', (event) => {
            console.warn('MongooseConector: mongoose connection disconnected.',event)
            this.scheduleReconnect()
        })
    }

    //One failure can be reported by several events, so only one retry is kept pending
    private scheduleReconnect(){
        if(this.closed || this.reconnectTimer){
            return
        }
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = undefined
            this.connect()
        }, this.getReconnectionTime)
    }

    async connect(){
        this.closed = false
        if(!this.hasMongoUri){
            throw new Error("MongooseConector: MONGO_URI not found")
        }

        try {
            await mongoose.connect(this.getMongoUri, this.getOptions)
        } catch (error) {
            console.error("MongooseConector: connect error", error)
            this.scheduleReconnect()
        }

    }

    async disconnect(){
        this.closed = true
        clearTimeout(this.reconnectTimer)
        this.reconnectTimer = undefined
        await mongoose.disconnect()
    }

}


export default MongooseConector
export {MongooseConector}
