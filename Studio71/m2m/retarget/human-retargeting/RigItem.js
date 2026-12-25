// Mesh2Motion MIT. See Kaynak/mesh2motion-app/LICENSE-MIT.MD
import Quat from './Quat.js';
import Vec3 from './Vec3.js';
// Rig data about a single joint
export class RigItem {
    idx = -1; // Joint Index
    pidx = -1; // Parent Joint Index
    swing = new Vec3(0, 0, 1); // Swing Direction - Z
    twist = new Vec3(0, 1, 0); // Twist Direction - Y
    /**
     * Initializes the RigItem from a Joint, setting its index, parent index,
     * and computing the swing and twist directions based on the joint's world rotation.
     * @param j - The Joint to initialize from.
     * @param swing - Optional swing direction vector.
     * @param twist - Optional twist direction vector.
     * @returns The current RigItem instance for chaining.
     */
    fromJoint(j, swing = null, twist = null) {
        this.idx = j.index;
        this.pidx = j.pindex;
        // Compute inverse direction on the current joint rotation
        if (swing !== null || twist !== null) {
            const joint_world_rotation = j.world.rot;
            const q = new Quat().fromInvert(joint_world_rotation);
            if (swing !== null)
                this.swing.fromQuat(q, swing);
            if (twist !== null)
                this.twist.fromQuat(q, twist);
        }
        return this;
    }
}
