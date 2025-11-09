import { H264Remuxer } from '../src/remuxer/h264.js';
import { H265Remuxer } from '../src/remuxer/h265.js';
import { H264Parser } from '../src/parsers/h264.js';
import { H265Parser } from '../src/parsers/h265.js';

const SPS_A = new Uint8Array([0, 0, 0, 0, 0]);
const SPS_B = new Uint8Array([1, 0, 0, 0, 0]);

describe('Remuxer dynamic config --', function() {
    let originalH264ReadSPS;
    let originalH265ReadSPS;

    beforeEach(function() {
        originalH264ReadSPS = H264Parser.readSPS;
        originalH265ReadSPS = H265Parser.readSPS;
    });

    afterEach(function() {
        H264Parser.readSPS = originalH264ReadSPS;
        H265Parser.readSPS = originalH265ReadSPS;
    });

    it('queues pending config when H264 SPS changes dimensions', function() {
        const remuxer = new H264Remuxer(1000, 0, 33);
        let callCount = 0;
        H264Parser.readSPS = () => {
            callCount++;
            if (callCount === 1) {
                return { width: 640, height: 360, fps: 30 };
            }
            return { width: 1280, height: 720, fps: 30 };
        };

        remuxer.parseSPS(SPS_A);
        assert.equal(remuxer.pendingConfig, null);

        remuxer.parseSPS(SPS_B);
        assert.equal(remuxer.pendingConfig.width, 1280);
        assert.equal(remuxer.awaitingKeyframe, true);
    });

    it('emits configChanged after H264 pending config applies', function() {
        const remuxer = new H264Remuxer(1000, 0, 33);
        remuxer.mp4track.pps = [new Uint8Array([1])];
        remuxer.pendingConfig = {
            width: 1920,
            height: 1080,
            fps: 30,
            codec: 'avc1.test',
            sps: new Uint8Array([1, 2, 3])
        };
        remuxer.awaitingKeyframe = true;
        let payload;
        remuxer.on('configChanged', (meta) => {
            payload = meta;
        });

        remuxer.applyPendingConfig();

        assert.equal(remuxer.pendingConfig, null);
        assert.equal(remuxer.mp4track.width, 1920);
        assert.equal(payload.width, 1920);
        assert.equal(remuxer.awaitingKeyframe, false);
    });

    it('queues pending config when H265 SPS changes dimensions', function() {
        const remuxer = new H265Remuxer(1000, 0, 33);
        let callCount = 0;
        H265Parser.readSPS = () => {
            callCount++;
            if (callCount === 1) {
                return baseH265Config();
            }
            const next = baseH265Config();
            next.width = 2560;
            next.height = 1440;
            return next;
        };

        remuxer.parseSPS(SPS_A);
        assert.equal(remuxer.pendingConfig, null);

        remuxer.parseSPS(SPS_B);
        assert.equal(remuxer.pendingConfig.width, 2560);
        assert.equal(remuxer.awaitingKeyframe, true);
    });

    function baseH265Config() {
        return {
            width: 640,
            height: 360,
            fps: 30,
            profile_space: 0,
            tier_flag: 0,
            profile_idc: 1,
            profile_compatibility_flags: 0,
            constraint_indicator_flags: [0, 0, 0, 0, 0, 0],
            level_idc: 120,
            chroma_format_idc: 1
        };
    }
});
